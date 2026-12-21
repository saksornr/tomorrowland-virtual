"""Render cast.js to independently seekable dialogue and facial tracks.

Python 3.10+, Node 22+ and ffmpeg with libmp3lame. For a clean session,
install requirements.txt and use hf download as shown in the README.
Only output banks ship. The model and tokens stay in the build directory.
"""
import argparse
import hashlib
import json
import os
import re
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from kokoro_onnx.tokenizer import Tokenizer
from scipy import signal
from scipy.ndimage import maximum_filter1d, uniform_filter1d

DIST = Path(__file__).resolve().parents[2] / "dist"
HZ = 24000
# First and second timbres, amount of the second, delivery speed and pitch.
# Mix in latent space before synthesis. No recorded impersonations.
ROLES = [
    ("am_michael", "am_puck", .13, 1.08, 1.01),
    ("bm_george", "bm_lewis", .27, 1.14, 1.01),
    ("am_fenrir", "am_michael", .39, 1.09, .98),
    ("bm_fable", "bm_george", .32, 1.12, 1.01),
    ("am_eric", "am_michael", .41, 1.07, 1.035),
    ("bm_lewis", "bm_fable", .24, 1.12, .98),
    ("am_puck", "am_echo", .18, 1.14, .975),
    ("am_echo", "am_michael", .38, 1.105, 1.03),
    ("af_heart", "af_sarah", .08, 1.095, .99),
    ("bf_emma", "bf_isabella", .16, 1.105, 1.01),
    ("af_bella", "af_heart", .15, 1.075, .985),
    ("bf_isabella", "bf_emma", .21, 1.10, 1.025),
    ("af_sarah", "af_bella", .16, 1.11, 1.025),
    ("af_nova", "af_heart", .41, 1.075, .97),
    ("bf_lily", "bf_emma", .38, 1.10, .986),
    ("af_kore", "af_heart", .37, 1.09, 1.015),
    ("af_heart", "af_bella", .44, 1.066, 1.027),
    ("am_fenrir", "am_echo", .32, 1.055, .976),
    ("am_puck", "am_michael", .33, 1.09, .981),
    ("af_kore", "af_bella", .36, 1.073, 1.006),
    ("af_aoede", "af_heart", .31, 1.105, 1.022),
    ("af_nicole", "af_sarah", .43, 1.015, 1.012),
    ("bm_daniel", "bm_george", .29, 1.064, .982),
]

# Keep the same vowel and stress in every introduction and repeated
# name, regardless of the punctuation that comes immediately after it.
NAMES = {
    "CJ": "sˌiː dʒˈeɪ", "Dre": "dɹˈeɪ",
    "Mali": "mɑːlˈiː", "Nara": "nˈɑːɹə", "Pim": "pˈɪm", "Kit": "kˈɪt",
    "Javier": "hˌɑːviˈɛɹ", "Eli": "ˈiːlaɪ", "Luis": "lʊˈiːs",
    "Remy": "ɹˈɛmi", "Caleb": "kˈeɪləb", "Reece": "ɹˈiːs",
    "Kian": "kˈiːən", "Amir": "əmˈɪɹ", "Bea": "bˈiː",
    "Ava": "ˈeɪvə", "Aria": "ˈɑːɹiə", "Tia": "tˈiə",
    "Camila": "kəmˈiːlə", "Kira": "kˈɪɹə", "Nia": "nˈiə",
}
PROPER_NAME = re.compile(r"\b(" + "|".join(NAMES) + r")\b")


class Studio:
    def __init__(self, root):
        self.root = root
        self.phonemes = Tokenizer()
        # Expose the encoder's own duration alignment. Silence, punctuation
        # and held sounds then line up with this take, even at another tempo.
        net = onnx.load(root / "onnx/model.onnx")
        net.graph.output.append(onnx.helper.make_tensor_value_info(
            "/encoder/Clip_output_0", onnx.TensorProto.FLOAT, [1, "tokens"]))
        opt = ort.SessionOptions()
        opt.intra_op_num_threads = min(2, os.cpu_count() or 1)
        opt.inter_op_num_threads = 1
        opt.log_severity_level = 3
        self.model = ort.InferenceSession(net.SerializeToString(), sess_options=opt,
                                          providers=["CPUExecutionProvider"])

    def voice(self, name):
        return np.fromfile(self.root / "voices" / (name + ".bin"),
                           dtype="<f").reshape(-1, 1, 256)

    def record(self, part, key, line):
        a, b, blend, pace, pitch = ROLES[part]
        lang = "en-us" if a.startswith("a") else "en-gb"
        style = (1 - blend) * self.voice(a) + blend * self.voice(b)
        spoken = line.replace("’", "'")
        spoken = spoken.replace("Understory", "Under story")
        # Keep each name in sentence order, including lines like
        # “Dre plays drums. CJ makes us sound good.”
        names = PROPER_NAME.findall(spoken)
        sounds = self.phonemes.phonemize(PROPER_NAME.sub("Ralph", spoken), lang=lang)
        if names:
            marker = self.phonemes.phonemize("Ralph", lang=lang)
            head, *parts = sounds.split(marker)
            assert len(names) == len(parts), (key, line, sounds)
            sounds = head + "".join(NAMES[name] + tail for name, tail in zip(names, parts))
        tokens = self.phonemes.tokenize(sounds)
        assert 0 < len(tokens) == len(sounds) < 500
        if key in {"five", "lead", "clap", "switch", "finish", "play"} or "." in key:
            pace *= 1.038
            pitch *= 1.026
        if key in {"boundary", "comfort", "sorry"}:
            pace *= .95
            pitch *= .978
        total, alignment = self.model.run(None, {
            "input_ids": np.array([[0, *tokens, 0]], dtype=np.int64),
            "style": style[len(tokens) - 1],
            "speed": np.array([pace], dtype="f"),
        })
        timings = alignment.ravel().astype(int)
        assert total.size == timings.sum() * 600
        return mix(total.ravel(), np.repeat(list(" " + sounds + " "), timings), pitch)


def mix(wav, phonemes, pitch):
    """Remove subsonic noise, tame peaks and pack 40 face samples per second."""
    wav = signal.sosfilt(signal.butter(2, 72, "highpass", fs=HZ, output="sos"), wav)
    power = (wav.reshape(-1, 600)**2).mean(axis=1)**.5
    peak = np.percentile(power, 93)
    assert peak > .002 and np.isfinite(wav).all()
    voiced = np.flatnonzero(power > .012 * peak)
    lo, hi = max(0, voiced[0] - 3), min(len(power), voiced[-1] + 6)
    count = round((hi - lo) / pitch)
    wav = signal.resample(wav[lo * 600:hi * 600], count * 600)
    wav *= .234 / peak
    # Catch narrow sibilants before encoding. A broadband limiter alone
    # can leave high inter-sample peaks in a resampled, decoded MP3.
    hiss = signal.sosfiltfilt(signal.butter(3, 5150, "highpass", fs=HZ, output="sos"), wav)
    envelope = uniform_filter1d(maximum_filter1d(np.abs(hiss), 288), 144)
    wav -= hiss * np.clip(1 - .42 / np.maximum(.01, envelope), 0, .78)
    wav = np.tanh(wav) * .9
    edge = np.linspace(0, 1, 720)
    wav[:720] *= edge
    wav[-720:] *= edge[::-1]
    # The first byte pairs jaw aperture with lip roundness. Both have a
    # short anticipation window. The second carries stress for the brows
    # and head, rather than forcing the whole face to flap with volume.
    jaw, lips = [], []
    for sound in phonemes:
        if sound in "pbm":
            shape = (0, .12)
        elif sound in "uvʊuwoʃʒɒɔɜɹ":
            shape = (.28 if sound in "uwʊv" else .57, .95 if sound != "v" else .3)
        elif sound in "aɑæɐʌ":
            shape = (1, 0)
        elif sound in "eɛəɚɪi":
            shape = (.59 if sound not in "ɪi" else .32, 0)
        elif sound in "fθðstz":
            shape = (.14, .1)
        elif sound.isalpha():
            shape = (.32, .1)
        else:
            shape = (None, None)
        jaw.append(shape[0])
        lips.append(shape[1])

    def curve(values):
        values = np.array(values, dtype=float)
        defined = np.flatnonzero(np.isfinite(values))
        return np.interp(np.arange(len(power)), defined, values[defined])

    def sample(values, lead=0):
        return np.interp(np.linspace(lo, hi, count, endpoint=False) + lead,
                         np.arange(len(power)), values)

    level = np.minimum(1., (power / peak)**.56)
    gap = sample(np.convolve(curve(jaw) * (.27 + .73 * level),
                             [.08, .24, .46, .22], "same"), 1.5)
    roundness = sample(np.convolve(curve(lips) * np.minimum(1, level * 2.7),
                                   [.14, .22, .28, .22, .14], "same"), 1)
    beat = sample(level)
    shape = np.empty((count, 2), dtype=np.uint8)
    shape[:, 0] = np.rint(gap * 15) + np.rint(roundness * 15) * 16
    shape[:, 1] = np.rint(beat * 255)
    shape[:2] = shape[-2:] = 0
    return (wav * 32767).astype("<i2").tobytes(), shape.tobytes()


def encode(raw):
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "speech.mp3"
        subprocess.run([os.environ.get("FFMPEG", "ffmpeg"), "-v", "error",
                        "-f", "s16le", "-ar", str(HZ), "-ac", "1",
                        "-i", "pipe:0", "-codec:a", "libmp3lame",
                        "-b:a", "56k", "-compression_level", "1", str(out)],
                       input=raw, check=True)
        return out.read_bytes()


def bake(studio, cache, dest, part, name, script):
    reel = bytearray()
    offsets = {}
    for key, line in script.items():
        if name == "sidecast":
            part = int(key.split(".")[0])
        version = "deess-1" + "/".join(NAMES[name] for name in PROPER_NAME.findall(line))
        stamp = json.dumps([version, ROLES[part], key, line]).encode()
        take = cache / (hashlib.sha256(stamp).hexdigest() + ".clip")
        if not take.exists():
            pcm, frames = studio.record(part, key, line)
            take.write_bytes(struct.pack("<I", len(frames)) + frames + encode(pcm))
        clip = take.read_bytes()
        size, = struct.unpack_from("<I", clip)
        assert 0 < size < 1000 and size % 2 == 0, (key, size)
        offsets[key] = [len(reel), size // 2, len(clip) - 4 - size]
        reel.extend(clip[4:])
    header = json.dumps(offsets, separators=(",", ":")).encode()
    (dest / (name + ".bin")).write_bytes(struct.pack("<I", len(header)) + header + reel)
    print(name, len(script), "lines", round(sum(r[1] for r in offsets.values()) / 40, 2),
          "seconds", len(reel), "bytes", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("model", type=Path)
    parser.add_argument("--cast", nargs="*")
    parser.add_argument("--dest", type=Path, default=DIST / "assets/voices")
    args = parser.parse_args()
    args.dest.mkdir(exist_ok=True, parents=True)
    cache = args.model / "takes"
    cache.mkdir(exist_ok=True)
    data = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        """import {script,performers} from './cast.js';
        import {sideLines} from './sidecast.js';
        const crowd = Object.assign({},...performers.map((_,i)=>sideLines(i)));
        console.log(JSON.stringify([...performers.map((name,i)=>[name,script(i)]),['sidecast',crowd]]))"""],
        cwd=DIST))
    studio = Studio(args.model)
    assert len(data) == len(ROLES) + 1
    for index, (name, script) in enumerate(data):
        if not args.cast or name in args.cast:
            bake(studio, cache, args.dest, index, name, script)


if __name__ == "__main__":
    main()
