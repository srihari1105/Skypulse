"""Conservative virtual-world grid routing."""
from heapq import heappush, heappop
from math import hypot, sqrt
CELL = 20
WIDTH, HEIGHT = 1000, 600

class Router:
    def __init__(self, rectangles, margin=10):
        self.blocked = set()
        self.cache = {}
        for ix in range(WIDTH // CELL + 1):
            for iy in range(HEIGHT // CELL + 1):
                x, y = ix * CELL, iy * CELL
                for r in rectangles:
                    if (x + CELL/2 >= r.x - margin and x - CELL/2 <= r.x + r.width + margin and y + CELL/2 >= r.y - margin and y - CELL/2 <= r.y + r.height + margin):
                        self.blocked.add((ix, iy))
                        break

    def find(self, start, goal):
        start, goal = tuple(start), tuple(goal)
        key = (start, goal)
        if key not in self.cache:
            self.cache[key] = self._find(start, goal)
        return self.cache[key]

    def _find(self, start, goal):
        for name, p in (("start", start), ("destination", goal)):
            if not (0 <= p[0] <= WIDTH and 0 <= p[1] <= HEIGHT):
                return None, f"{name} outside virtual world"
        def node(p):
            return (round(p[0] / CELL), round(p[1] / CELL))
        a, b = node(start), node(goal)
        if a in self.blocked:
            return None, "start cell blocked by obstacle or safety margin"
        if b in self.blocked:
            return None, "destination cell blocked by obstacle or safety margin"
        if a == b:
            return ([start, goal] if start != goal else [start]), None
        def heuristic(n):
            dx, dy = abs(n[0]-b[0]), abs(n[1]-b[1])
            return CELL * (max(dx, dy) + (sqrt(2)-1)*min(dx, dy))
        heap = [(heuristic(a), 0, a)]
        costs = {a: 0}
        parent = {}
        while heap:
            _, cost, current = heappop(heap)
            if cost > costs[current] + 1e-9:
                continue
            if current == b:
                nodes = [b]
                while nodes[-1] != a:
                    nodes.append(parent[nodes[-1]])
                nodes.reverse()
                points = [start] + [(x*CELL, y*CELL) for x,y in nodes] + [goal]
                path = [points[0]]
                for p in points[1:]:
                    if p != path[-1]:
                        path.append(p)
                return path, None
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                nxt = (current[0]+dx, current[1]+dy)
                if not (0 <= nxt[0] <= WIDTH//CELL and 0 <= nxt[1] <= HEIGHT//CELL) or nxt in self.blocked:
                    continue
                if dx and dy and ((current[0]+dx,current[1]) in self.blocked or (current[0],current[1]+dy) in self.blocked):
                    continue
                newcost = cost + CELL * (sqrt(2) if dx and dy else 1)
                if newcost < costs.get(nxt, float("inf")):
                    costs[nxt] = newcost
                    parent[nxt] = current
                    heappush(heap, (newcost + heuristic(nxt), newcost, nxt))
        return None, "destination unreachable on grid"

def distance(path):
    return sum(hypot(b[0]-a[0], b[1]-a[1]) for a,b in zip(path, path[1:]))
