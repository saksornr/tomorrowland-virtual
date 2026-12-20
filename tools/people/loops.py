"""Quad edge loops for mouths, cuffs and collars."""
from collections import defaultdict


class Loops:
    def __init__(self, quads):
        self.adj = defaultdict(set)
        self.link = set()
        for a,b,c,d in quads:
            for u,v,w in ((a,b,c),(b,c,d),(c,d,a),(d,a,b)):
                self.adj[v].update((u,w))
                self.link.add((u,v,w))
                self.link.add((w,v,u))

    def walk(self, start, after):
        line = [start]
        a,b = start,after
        while b not in line:
            line.append(b)
            choices = [c for c in self.adj[b] if c != a and (a,b,c) not in self.link]
            if len(choices) != 1:
                break
            a,b = b,choices[0]
        return line

    def region(self, seed, stop):
        block = set(stop)
        found = {seed}
        stack = [seed]
        while stack:
            for v in self.adj[stack.pop()]:
                if v not in block and v not in found:
                    found.add(v)
                    stack.append(v)
        return sorted(found)
