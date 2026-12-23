#!/bin/bash
# usage: run.sh script args ; ICD=lvp|sw
if [ "$ICD" = sw ]; then I=/opt/swiftshader-llvm-fast/vk_swiftshader_icd.json; else I=/opt/lavapipe/lvp_icd.json; fi
export VK_ICD_FILENAMES=$I VK_DRIVER_FILES=$I LP_NUM_THREADS=3
cd /tmp/claude-0/s/539883421122/scratchpad/dawn; exec timeout ${T:-110} node "$@"
