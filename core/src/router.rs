//! Orthogonal A* with turn costs, through-hole pads and two independent layers.
//! Every pad centre is a grid vertex. This preserves arbitrary off-grid endpoints.
use crate::{union::Union, Input};
mod layers;
use std::{cmp::Reverse, collections::BinaryHeap};

const PITCH: f64 = 5.;
const EDGE: f64 = 5.;
const PAD_TRACE: f64 = 5.; // 3.4 pad radius + 0.7 half trace + 0.9 gap
const PAD_PAD: f64 = 7.7;
const TRACE_TRACE: f64 = 2.4;
const EMPTY: usize = usize::MAX;
const BLOCKED: usize = EMPTY - 1;
const BEND_COST: u32 = 8000;
const MAX_CELLS: usize = 262144;
const MAX_PATH_VERTICES: usize = 131072;

#[derive(Clone, Copy)]
struct Point(f64, f64);

struct Grid {
    x: Vec<f64>,
    y: Vec<f64>,
}

impl Grid {
    fn axis(min: f64, max: f64, extra: impl Iterator<Item = f64>) -> Vec<f64> {
        let count = ((max - min) / PITCH).floor() as usize;
        let mut values = (0..=count)
            .map(|i| min + PITCH * i as f64)
            .collect::<Vec<_>>();
        values.push(max);
        values.extend(extra);
        values.sort_by(|a, b| a.partial_cmp(b).unwrap());
        values.dedup();
        values
    }

    fn point(&self, i: usize) -> Point {
        Point(self.x[i % self.x.len()], self.y[i / self.x.len()])
    }

    fn cell(&self, p: Point) -> usize {
        self.x
            .binary_search_by(|v| v.partial_cmp(&p.0).unwrap())
            .unwrap()
            + self.x.len()
                * self
                    .y
                    .binary_search_by(|v| v.partial_cmp(&p.1).unwrap())
                    .unwrap()
    }

    /// Mark a disk around a point. Every visited trace vertex is marked, so any
    /// later crossing or closest approach is checked even on the nonuniform grid.
    fn mark(
        &self,
        used: &mut [usize],
        pos: usize,
        net: usize,
        radius: f64,
        budget: &mut usize,
    ) -> Option<()> {
        let Point(x, y) = self.point(pos);
        let start_x = self.x.partition_point(|&a| a <= x - radius);
        let end_x = self.x.partition_point(|&a| a < x + radius);
        let start_y = self.y.partition_point(|&a| a <= y - radius);
        let end_y = self.y.partition_point(|&a| a < y + radius);
        *budget = budget.checked_sub((end_x - start_x) * (end_y - start_y))?;
        for row in start_y..end_y {
            for col in start_x..end_x {
                let dx = self.x[col] - x;
                let dy = self.y[row] - y;
                if dx * dx + dy * dy >= radius * radius - 1e-9 {
                    continue;
                }
                let cell = &mut used[row * self.x.len() + col];
                *cell = if *cell == EMPTY || *cell == net {
                    net
                } else {
                    BLOCKED
                };
            }
        }
        Some(())
    }

    // A continuous locked segment may cross between grid vertices. Inflating by
    // half a pitch covers both arbitrary bends and diagonal crossings.
    fn reserve(
        &self,
        used: &mut [usize],
        a: Point,
        b: Point,
        net: usize,
        budget: &mut usize,
    ) -> Option<()> {
        let radius = (if net == BLOCKED { EDGE } else { TRACE_TRACE }) + PITCH / 2.;
        let xs = self.x.partition_point(|&v| v < a.0.min(b.0) - radius);
        let xe = self.x.partition_point(|&v| v <= a.0.max(b.0) + radius);
        let ys = self.y.partition_point(|&v| v < a.1.min(b.1) - radius);
        let ye = self.y.partition_point(|&v| v <= a.1.max(b.1) + radius);
        *budget = budget.checked_sub((xe - xs) * (ye - ys))?;
        let dx = b.0 - a.0;
        let dy = b.1 - a.1;
        let len = (dx * dx + dy * dy).max(1e-18);
        for y in ys..ye {
            for x in xs..xe {
                let u = self.x[x] - a.0;
                let v = self.y[y] - a.1;
                let t = ((u * dx + v * dy) / len).clamp(0., 1.);
                if (u - t * dx).powi(2) + (v - t * dy).powi(2) < radius * radius {
                    let cell = &mut used[y * self.x.len() + x];
                    *cell = if *cell == EMPTY || *cell == net {
                        net
                    } else {
                        BLOCKED
                    };
                }
            }
        }
        Some(())
    }

    // Scanline even/odd fill over *all* loops, then exclude a continuous band
    // around each edge. Half a grid step of inflation protects spans crossing
    // a very narrow notch between two otherwise legal vertices.
    fn profile(
        &self,
        input: &mut Input,
        layers: &mut [Vec<usize>; 2],
        budget: &mut usize,
    ) -> Option<()> {
        if input.number()? != -36. {
            return None;
        }
        let count = input.index(33)?;
        if count == 0 {
            return None;
        }
        let mut edges = Vec::new();
        let mut mask = vec![EMPTY; self.x.len() * self.y.len()];
        for _ in 0..count {
            let n = input.index(2048)?;
            if n < 3 || edges.len() + n > 2048 {
                return None;
            }
            let mut points = Vec::with_capacity(n);
            for _ in 0..n {
                let pt = Point(input.number()?, input.number()?);
                if ![pt.0, pt.1].iter().all(|v| v.abs() <= 2e6) {
                    return None;
                }
                points.push(pt);
            }
            for i in 0..n {
                let (a, b) = (points[i], points[(i + 1) % n]);
                self.reserve(&mut mask, a, b, BLOCKED, budget)?;
                edges.push((a, b));
            }
        }
        *budget = budget.checked_sub(edges.len() * self.y.len() + mask.len())?;
        let mut crossings = Vec::new();
        for (row, &y) in self.y.iter().enumerate() {
            crossings.clear();
            for &(Point(x0, y0), Point(x1, y1)) in &edges {
                if (y0 > y) != (y1 > y) {
                    crossings.push(x0 + (y - y0) * (x1 - x0) / (y1 - y0));
                }
            }
            crossings.sort_unstable_by(f64::total_cmp);
            let mut k = 0;
            for (col, &x) in self.x.iter().enumerate() {
                while k < crossings.len() && crossings[k] <= x {
                    k += 1;
                }
                let idx = row * self.x.len() + col;
                if k % 2 == 0 || mask[idx] == BLOCKED {
                    layers[0][idx] = BLOCKED;
                    layers[1][idx] = BLOCKED;
                }
            }
        }
        Some(())
    }

    fn distance(&self, a: usize, b: usize) -> u32 {
        let Point(ax, ay) = self.point(a);
        let Point(bx, by) = self.point(b);
        (((ax - bx).abs() + (ay - by).abs()) * 1000.).round() as u32
    }
}

struct Path {
    cells: Vec<usize>,
    cost: u32,
    layer: usize,
}

struct Search {
    dist: Vec<u32>,
    parent: Vec<usize>,
    touched: Vec<usize>,
    queue: BinaryHeap<Reverse<(u32, u32, usize, u32)>>,
    remaining: usize,
}

impl Search {
    fn new(n: usize) -> Self {
        Self {
            dist: vec![u32::MAX; 2 * n],
            parent: vec![EMPTY; 2 * n],
            touched: vec![],
            queue: BinaryHeap::new(),
            remaining: 2_000_000,
        }
    }

    fn find(
        &mut self,
        grid: &Grid,
        used: &[usize],
        net: usize,
        start: usize,
        end: usize,
        layer: usize,
        upper: u32,
    ) -> Option<Path> {
        let free = |cell: usize| used[cell] == EMPTY || used[cell] == net;
        if !free(start) || !free(end) || start == end {
            return None;
        }
        self.queue.clear();
        for v in self.touched.drain(..) {
            self.dist[v] = u32::MAX;
        }
        for axis in 0..2 {
            let state = 2 * start + axis;
            self.dist[state] = 0;
            self.parent[state] = EMPTY;
            self.touched.push(state);
            self.queue.push(Reverse((0, 0, state, 0)));
        }
        let w = grid.x.len();
        while let Some(Reverse((estimate, _, state, cost))) = self.queue.pop() {
            if estimate >= upper || self.remaining == 0 {
                return None;
            }
            self.remaining -= 1;
            if self.dist[state] != cost {
                continue;
            }
            let cell = state / 2;
            if cell == end {
                let mut cells = vec![];
                let mut st = state;
                while st != EMPTY {
                    cells.push(st / 2);
                    st = self.parent[st];
                }
                cells.reverse();
                return Some(Path { cells, cost, layer });
            }
            let neighbors = [
                (cell % w != 0, cell.wrapping_sub(1), 0),
                (cell % w + 1 < w, cell + 1, 0),
                (cell >= w, cell.wrapping_sub(w), 1),
                (cell + w < used.len(), cell + w, 1),
            ];
            for (exists, to, axis) in neighbors {
                if !exists || !free(to) {
                    continue;
                }
                let penalty = if axis == state % 2 { 0 } else { BEND_COST };
                let next = to * 2 + axis;
                let g = cost.saturating_add(penalty + grid.distance(cell, to).max(1));
                if g >= self.dist[next] {
                    continue;
                }
                let h = grid.distance(to, end);
                if g.saturating_add(h) >= upper {
                    continue;
                }
                if self.dist[next] == u32::MAX {
                    self.touched.push(next);
                }
                self.dist[next] = g;
                self.parent[next] = state;
                self.queue.push(Reverse((g + h, h, next, g)));
            }
        }
        None
    }
}

/// Input: board x/y/w/h, pin and wire counts, (x,y)*, (a,b,preferred layer)*.
/// Output: number of wires, then (layer, bend count, (x,y)*) for each wire.
/// Layer -1 denotes failure. Partial paths and clipped endpoints are never returned.
pub(crate) fn route(input: &mut Input) -> Option<Vec<f64>> {
    run(input, None)
}

struct Options {
    passes: usize,
    drill: bool,
}

/// Task 12 prepends pass limit and via permission to the legacy route packet.
/// Each output bend adds a binary plated-transition field to its x/y pair.
pub(crate) fn improve(input: &mut Input) -> Option<Vec<f64>> {
    let passes = input.index(24)?;
    let drill = input.index(1)? == 1;
    if !(1..=24).contains(&passes) {
        return None;
    }
    run(input, Some(Options { passes, drill }))
}

fn run(input: &mut Input, passes: Option<Options>) -> Option<Vec<f64>> {
    let x = input.number()?;
    let y = input.number()?;
    let w = input.number()?;
    let h = input.number()?;
    let np = input.index(4096)?;
    let nw = input.index(1024)?;
    if ![x, y].iter().all(|v| v.abs() < 1e7)
        || ![w, h].iter().all(|v| *v >= 2. * EDGE && *v <= 10000.)
        || x + EDGE > x + w - EDGE
        || y + EDGE > y + h - EDGE
    {
        return None;
    }
    let mut pads = Vec::new();
    for _ in 0..np {
        let p = Point(input.number()?, input.number()?);
        if !p.0.is_finite() || !p.1.is_finite() {
            return None;
        }
        pads.push(p);
    }
    let inside =
        |p: Point| p.0 >= x + EDGE && p.0 <= x + w - EDGE && p.1 >= y + EDGE && p.1 <= y + h - EDGE;
    let mut nets = Union::new(np);
    let mut requests = Vec::new();
    let mut pairs = Vec::new();
    for i in 0..nw {
        let a = input.index(np)?;
        let b = input.index(np)?;
        let layer = input.index(1)?;
        pairs.push((a, b, layer));
        if a == np || b == np || a == b {
            continue;
        }
        nets.join(a, b);
        if inside(pads[a]) && inside(pads[b]) {
            requests.push((i, a, b, layer));
        }
    }
    let (net, _) = nets.labels();
    let grid = Grid {
        x: Grid::axis(
            x + EDGE,
            x + w - EDGE,
            pads.iter().filter(|&&p| inside(p)).map(|p| p.0),
        ),
        y: Grid::axis(
            y + EDGE,
            y + h - EDGE,
            pads.iter().filter(|&&p| inside(p)).map(|p| p.1),
        ),
    };
    let size = grid.x.len() * grid.y.len();
    if size > MAX_CELLS {
        return None;
    }
    let mut obstacles = vec![EMPTY; size];
    let mut budget = 12_000_000;
    let mut colliding = vec![false; np];
    for (i, &p) in pads.iter().enumerate() {
        for (j, &q) in pads[..i].iter().enumerate() {
            let dx = p.0 - q.0;
            let dy = p.1 - q.1;
            if dx * dx + dy * dy < PAD_PAD * PAD_PAD - 1e-9 && net[i] != net[j] {
                colliding[i] = true;
                colliding[j] = true;
            }
        }
        // A partially overhanging pad can still obstruct a trace inside the board.
        if p.0 <= x || p.0 >= x + w || p.1 <= y || p.1 >= y + h {
            continue;
        }
        let nearest = Point(
            p.0.clamp(x + EDGE, x + w - EDGE),
            p.1.clamp(y + EDGE, y + h - EDGE),
        );
        if inside(p) {
            grid.mark(&mut obstacles, grid.cell(p), net[i], PAD_TRACE, &mut budget)?;
        } else {
            // Conservative projection onto the nearest grid crossing.
            let ix = grid
                .x
                .partition_point(|&v| v < nearest.0)
                .min(grid.x.len() - 1);
            let iy = grid
                .y
                .partition_point(|&v| v < nearest.1)
                .min(grid.y.len() - 1);
            grid.mark(
                &mut obstacles,
                iy * grid.x.len() + ix,
                net[i],
                PAD_TRACE + PITCH,
                &mut budget,
            )?;
        }
    }
    requests.sort_by_key(|&(_, a, b, _)| grid.distance(grid.cell(pads[a]), grid.cell(pads[b])));
    let mut used = [obstacles.clone(), obstacles];
    let mut keep_layout = Vec::new();
    let mut answers = vec![vec![-1., 0.]; nw];
    // Optional suffix: count, then (request index, number of bends, x/y pairs).
    // Absence keeps existing native and WebAssembly callers compatible.
    if input.0.len() > 0 {
        let count = input.index(nw)?;
        let mut held = vec![false; nw];
        for _ in 0..count {
            let i = input.index(nw.checked_sub(1)?)?;
            let (a, b, layer) = pairs[i];
            if a >= np || b >= np || a == b || held[i] {
                return None;
            }
            held[i] = true;
            let n = input.index(2048)?;
            let mut last = pads[a];
            let mut answer = vec![layer as f64, n as f64];
            for _ in 0..n {
                let next = Point(input.number()?, input.number()?);
                if !(next.0.abs() <= 1e6 && next.1.abs() <= 1e6) {
                    return None;
                }
                grid.reserve(&mut used[layer], last, next, net[a], &mut budget)?;
                if passes.is_some() {
                    keep_layout.push((last, next));
                }
                last = next;
                answer.extend([next.0, next.1]);
            }
            grid.reserve(&mut used[layer], last, pads[b], net[a], &mut budget)?;
            if passes.is_some() {
                keep_layout.push((last, pads[b]));
            }
            answers[i] = answer;
        }
        if input.0.len() != 0 {
            grid.profile(input, &mut used, &mut budget)?;
            if input.0.len() != 0 {
                return None;
            }
        }
        requests.retain(|r| !held[r.0]);
    }
    if let Some(passes) = passes {
        return layers::solve(
            &grid,
            used,
            answers,
            requests,
            &net,
            &pads,
            &colliding,
            &keep_layout,
            passes,
        );
    }
    let mut finder = Search::new(size);
    let mut remaining = MAX_PATH_VERTICES;
    for (i, a, b, preferred) in requests {
        if colliding[a] || colliding[b] {
            continue;
        }
        let start = grid.cell(pads[a]);
        let end = grid.cell(pads[b]);
        let mut best: Option<Path> = None;
        for layer in [preferred, 1 - preferred] {
            let upper = best.as_ref().map_or(u32::MAX, |p| p.cost);
            if upper <= grid.distance(start, end) {
                break;
            }
            if let Some(path) = finder.find(&grid, &used[layer], net[a], start, end, layer, upper) {
                best = Some(path);
            }
        }
        let Some(path) = best else { continue };
        if path.cells.len() > remaining {
            continue;
        }
        remaining -= path.cells.len();
        for &c in &path.cells {
            grid.mark(&mut used[path.layer], c, net[a], TRACE_TRACE, &mut budget)?;
        }
        let mut answer = vec![path.layer as f64, 0.];
        for triple in path.cells.windows(3) {
            let w = grid.x.len();
            if triple[0] / w != triple[2] / w && triple[0] % w != triple[2] % w {
                let Point(px, py) = grid.point(triple[1]);
                answer.extend([px, py]);
            }
        }
        answer[1] = ((answer.len() - 2) / 2) as f64;
        answers[i] = answer;
    }
    let mut output = vec![nw as f64];
    output.extend(answers.into_iter().flatten());
    Some(output)
}
