//! Two-layer A* with physical plated transitions, deterministic net ordering
//! retries and a strict per-call search limit. Coordinates are editor units.
use super::*;

// Dimensions are in editor units (1 u = 0.254 mm). An automatic via
// has a 0.8128 mm copper land and a 0.400 mm plated drill.
const VIA_VIA: f64 = 4.1;
const VIA_PAD: f64 = 5.9;
const VIA_TRACK: f64 = 3.2;
const NO_VIA: u32 = 0;

#[derive(Clone, Copy)]
struct Link {
    slot: usize,
    net: usize,
    a: usize,
    b: usize,
    preferred: usize,
    length: u32,
}

struct Route {
    // Layer is encoded by adding the cell count. Consecutive points at
    // equal coordinates on opposite layers form one plated connection.
    nodes: Vec<usize>,
}

struct Frontier {
    dist: Vec<u32>,
    parent: Vec<usize>,
    touched: Vec<usize>,
    // 4 * MAX_CELLS fits u32. Keep heap entries 16 bytes on desktop and Wasm.
    queue: BinaryHeap<Reverse<(u32, u32, u32, u32)>>,
    steps: usize,
}

#[derive(Clone)]
struct Occupancy {
    copper: [Vec<usize>; 2],
    drill: Vec<usize>,
}
impl Occupancy {
    fn clear(&self, layer: usize, cell: usize, net: usize) -> bool {
        let v = self.copper[layer][cell];
        v == EMPTY || v == net
    }
    fn drillable(&self, cell: usize, net: usize) -> bool {
        let v = self.drill[cell];
        (v == EMPTY || v == net) && self.clear(0, cell, net) && self.clear(1, cell, net)
    }
}

impl Frontier {
    fn new(size: usize) -> Self {
        Self {
            dist: vec![u32::MAX; 4 * size],
            parent: vec![EMPTY; 4 * size],
            touched: vec![],
            queue: BinaryHeap::new(),
            steps: 12_000_000,
        }
    }
    #[inline]
    fn push(&mut self, index: usize, from: usize, cost: u32, h: u32) {
        if cost >= self.dist[index] {
            return;
        }
        if self.dist[index] == u32::MAX {
            self.touched.push(index)
        }
        self.dist[index] = cost;
        self.parent[index] = from;
        self.queue
            .push(Reverse((cost.saturating_add(h), h, index as u32, cost)));
    }
    fn find(
        &mut self,
        g: &Grid,
        map: &Occupancy,
        r: Link,
        via_cost: u32,
        turn: u32,
    ) -> Option<Route> {
        let n = map.drill.len();
        let w = g.x.len();
        if r.a == r.b || self.steps == 0 {
            return None;
        }
        self.queue.clear();
        for s in self.touched.drain(..) {
            self.dist[s] = u32::MAX;
        }
        for layer in [r.preferred, 1 - r.preferred] {
            if !map.clear(layer, r.a, r.net) {
                continue;
            }
            for axis in 0..2 {
                self.push(
                    2 * (r.a + layer * n) + axis,
                    EMPTY,
                    u32::from(layer != r.preferred),
                    r.length,
                )
            }
        }
        let mut remaining = n.saturating_mul(6).clamp(2000, 600_000);
        while let Some(Reverse((_, _, s, cost))) = self.queue.pop() {
            if self.steps == 0 || remaining == 0 {
                return None;
            }
            self.steps -= 1;
            remaining -= 1;
            let s = s as usize;
            if cost != self.dist[s] {
                continue;
            }
            let v = s / 2;
            let at = v % n;
            let layer = v / n;
            if at == r.b {
                let mut nodes = Vec::new();
                let mut state = s;
                while state != EMPTY {
                    nodes.push(state / 2);
                    state = self.parent[state];
                }
                nodes.reverse();
                return Some(Route { nodes });
            }
            for (ok, to, axis) in [
                (at % w != 0, at.wrapping_sub(1), 0),
                (at % w + 1 < w, at + 1, 0),
                (at >= w, at.wrapping_sub(w), 1),
                (at + w < n, at + w, 1),
            ] {
                if !ok || !map.clear(layer, to, r.net) {
                    continue;
                }
                let penalty = if axis == s % 2 { 0 } else { turn };
                let step = g.distance(at, to).max(1);
                let candidate = cost.saturating_add(
                    step + penalty
                        + if layer != axis && via_cost > 0 && via_cost < 60000 {
                            step / 2
                        } else {
                            0
                        },
                );
                let ix = 2 * (to + layer * n) + axis;
                if candidate >= self.dist[ix] {
                    continue;
                }
                let bend = if (axis == 0 && to / w != r.b / w) || (axis == 1 && to % w != r.b % w) {
                    turn
                } else {
                    0
                };
                self.push(ix, s, candidate, g.distance(to, r.b) * 11 / 10 + bend)
            }
            if at != r.a && via_cost != 0 && map.drillable(at, r.net) {
                let c = cost.saturating_add(via_cost);
                for axis in 0..2 {
                    self.push(
                        2 * ((1 - layer) * n + at) + axis,
                        s,
                        c,
                        g.distance(at, r.b) * 11 / 10,
                    )
                }
            }
        }
        None
    }
}

// Emit one point per corner or drill. Verify drill-to-drill separation
// for holes on the new route as well as those from earlier requests.
fn pack(g: &Grid, path: &Route, n: usize) -> Option<(Vec<f64>, usize)> {
    let mut data = vec![(path.nodes[0] / n) as f64, 0.];
    let mut holes: Vec<Point> = Vec::new();
    let width = g.x.len();
    for triple in path.nodes.windows(3) {
        let (a, b, c) = (triple[0] % n, triple[1] % n, triple[2] % n);
        if a == b {
            continue;
        }
        if b != c && (a / width == c / width || a % width == c % width) {
            continue;
        }
        let p = g.point(b);
        if b == c {
            if holes.len() >= 48
                || holes
                    .iter()
                    .any(|q| (p.0 - q.0).powi(2) + (p.1 - q.1).powi(2) < VIA_VIA * VIA_VIA - 1e-9)
            {
                return None;
            }
            holes.push(p)
        }
        data.extend([p.0, p.1, if b == c { 1. } else { 0. }]);
    }
    data[1] = ((data.len() - 2) / 3) as f64;
    Some((data, holes.len()))
}

fn lay(g: &Grid, map: &mut Occupancy, path: &Route, net: usize, budget: &mut usize) -> Option<()> {
    let n = map.drill.len();
    for (i, &vertex) in path.nodes.iter().enumerate() {
        let p = vertex % n;
        if i > 0 && path.nodes[i - 1] % n == p {
            for layer in &mut map.copper {
                g.mark(layer, p, net, VIA_TRACK, budget)?
            }
            g.mark(&mut map.drill, p, BLOCKED, VIA_VIA, budget)?;
        } else {
            g.mark(&mut map.copper[vertex / n], p, net, TRACE_TRACE, budget)?;
            g.mark(&mut map.drill, p, net, VIA_TRACK, budget)?;
        }
    }
    Some(())
}

pub(super) fn solve(
    g: &Grid,
    copper: [Vec<usize>; 2],
    mut initial: Vec<Vec<f64>>,
    requests: Vec<(usize, usize, usize, usize)>,
    net: &[usize],
    pads: &[Point],
    colliding: &[bool],
    locks: &[(Point, Point)],
    options: Options,
) -> Option<Vec<f64>> {
    let n = copper[0].len();
    let mut mask = vec![EMPTY; n];
    let mut budget = 48_000_000;
    for &p in pads {
        if p.0 >= g.x[0] && p.1 >= g.y[0] && p.0 <= *g.x.last()? && p.1 <= *g.y.last()? {
            g.mark(&mut mask, g.cell(p), BLOCKED, VIA_PAD, &mut budget)?;
        } else {
            g.reserve(&mut mask, p, p, BLOCKED, &mut budget)?;
        }
    }
    for &(a, b) in locks {
        // All locked segments forbid drilling into their clearance envelope.

        g.reserve(&mut mask, a, b, BLOCKED, &mut budget)?;
    }
    for kept in &mut initial {
        if kept[0] < 0. {
            continue;
        }
        let mut fixed = kept[..2].to_vec();
        for bend in kept[2..].chunks_exact(2) {
            fixed.extend([bend[0], bend[1], 0.]);
        }
        *kept = fixed;
    }
    let base = Occupancy {
        copper,
        drill: mask,
    };
    let mut links = Vec::new();
    for (slot, u, v, preferred) in requests {
        if colliding[u] || colliding[v] {
            continue;
        }
        let (a, b) = (g.cell(pads[u]), g.cell(pads[v]));
        links.push(Link {
            slot,
            net: net[u],
            a,
            b,
            preferred,
            length: g.distance(a, b),
        });
    }
    let mut search = Frontier::new(n);
    let mut best = initial.clone();
    let mut paths: Vec<Option<Route>> = (0..initial.len()).map(|_| None).collect();
    // Score all candidates in the same unit. A* preferences and per-pass
    // penalties affect exploration only, never the final comparison.
    let metric = |p: &Route, points: usize, holes: usize| -> u64 {
        let length: u64 = p
            .nodes
            .windows(2)
            .map(|t| u64::from(g.distance(t[0] % n, t[1] % n)))
            .sum();
        length + points as u64 * 6000 + holes as u64 * 95000
    };
    let mut score = (usize::MAX, u64::MAX, usize::MAX);
    let mut misses = vec![0usize; initial.len()];
    let mut random = 0x561a_0435_u32;
    let mut next = || {
        random = random.wrapping_mul(1664525).wrapping_add(1013904223);
        random
    };
    'passes: for pass in 0..options.passes {
        let refine = score.0 == 0 && pass >= 6;
        // Keep a reserve for the rip-up phase on congested boards.
        if refine && search.steps < 3_500_000 {
            break;
        }
        let mut order = links.clone();
        if pass % 4 == 1 {
            order.reverse();
        }
        if pass >= 2 {
            for j in (1..order.len()).rev() {
                order.swap(j, (next() as usize) % (j + 1))
            }
            if pass % 2 == 0 {
                order.sort_by_key(|r| Reverse(misses[r.slot]));
            }
            for r in &mut order {
                r.preferred = ((next() >> 16) & 1) as usize;
            }
        }
        let mut map = base.clone();
        let mut trial = initial.clone();
        let mut temp: Vec<Option<Route>> = (0..initial.len()).map(|_| None).collect();
        let (mut count, mut cost, mut left) = (0usize, 0u64, 0usize);
        let mut points = MAX_PATH_VERTICES;
        for r in order {
            if search.steps == 0 {
                break 'passes;
            }
            // Start without holes, then try length-first and preferred-direction
            // alternatives. The ordering is independent of the document name.
            let via_cost = if !options.drill {
                NO_VIA
            } else if options.passes == 1 {
                105000
            } else if refine {
                [140000, 115000, 160000, 95000][pass % 4]
            } else {
                [NO_VIA, 135000, 90000, 32000, 30000, 170000, 30000, 22000][pass % 8]
            };
            let turn = if pass % 3 == 0 { BEND_COST } else { 3800 };
            let Some((route, data, drills)) =
                search.find(g, &map, r, via_cost, turn).and_then(|path| {
                    let (data, drills) = pack(g, &path, n)?;
                    Some((path, data, drills))
                })
            else {
                misses[r.slot] += 1;
                left += 1;
                continue;
            };
            if route.nodes.len() > points
                || data[1] > 2048.
                || lay(g, &mut map, &route, r.net, &mut budget).is_none()
            {
                break 'passes;
            }
            points -= route.nodes.len();
            count += drills;
            cost += metric(&route, data[1] as usize, drills);
            trial[r.slot] = data;
            temp[r.slot] = Some(route);
        }
        let current = (left, cost, count);
        if current < score {
            score = current;
            best = trial;
            paths = temp;
        }
        if score.0 == 0 && (score.2 == 0 || pass >= 12) {
            break;
        }
    }
    // Remove one track at a time. Restore it unless a cheaper path is strictly
    // legal against all other routes. This stage can never create an open.
    let mut work: Vec<_> = links
        .iter()
        .filter_map(|r| {
            let via = best[r.slot][2..]
                .chunks_exact(3)
                .filter(|b| b[2] > 0.)
                .count();
            (best[r.slot][0] >= 0.).then_some((*r, via))
        })
        .collect();
    work.sort_by_key(|(r, v)| (Reverse(*v), r.slot));
    let mut vertices = paths.iter().flatten().map(|p| p.nodes.len()).sum::<usize>();
    'cleanup: for (r, holes) in work {
        if search.steps == 0 || budget < 40000 {
            break;
        }
        let mut map = base.clone();
        for k in &links {
            if k.slot == r.slot {
                continue;
            }
            if let Some(path) = &paths[k.slot] {
                if lay(g, &mut map, path, k.net, &mut budget).is_none() {
                    break 'cleanup;
                }
            }
        }
        let Some(prev) = paths[r.slot].as_ref() else {
            continue;
        };
        let old = metric(prev, best[r.slot][1] as usize, holes);
        let Some(path) = search.find(g, &map, r, if holes == 0 { NO_VIA } else { 101000 }, 6000)
        else {
            continue;
        };
        let Some((data, new_holes)) = pack(g, &path, n) else {
            continue;
        };
        let size = vertices - prev.nodes.len() + path.nodes.len();
        if size <= MAX_PATH_VERTICES
            && data[1] <= 2048.
            && new_holes <= holes
            && metric(&path, data[1] as usize, new_holes) < old
        {
            vertices = size;
            best[r.slot] = data;
            paths[r.slot] = Some(path)
        }
    }
    if score.0 == usize::MAX {
        return None;
    }
    let mut result = vec![best.len() as f64];
    result.extend(best.into_iter().flatten());
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn barriers() -> Vec<f64> {
        // A wall on F.Cu at x=30 and a wall on B.Cu at x=70.
        // Both run from one keepout edge to the other.
        vec![
            8., 1., 0., 0., 100., 100., 6., 3., 30., 5., 30., 95., 70., 5., 70., 95., 10., 50.,
            90., 50., 0., 1., 0., 2., 3., 1., 4., 5., 0., 2., 0., 0., 1., 0.,
        ]
    }
    fn solve(raw: &[f64]) -> Option<Vec<f64>> {
        super::super::improve(&mut Input(raw.iter()))
    }
    #[test]
    fn switch_once_without_touching_locks() {
        let data = barriers();
        let a = solve(&data).unwrap();
        assert_eq!(a, solve(&data).unwrap());
        assert_eq!(&a[..7], &[3., 0., 0., 1., 0., 1., 1.]);
        assert!((40.0..=60.0).contains(&a[7]));
        assert_eq!(&a[8..], &[50., 1.])
    }
    #[test]
    fn one_pass_still_honors_drill_permission() {
        let mut raw = barriers();
        raw[0] = 1.;
        assert_eq!(solve(&raw).unwrap()[9], 1.);
        raw[1] = 0.;
        assert_eq!(solve(&raw).unwrap()[5], -1.);
    }
    #[test]
    fn no_permission_no_drill() {
        let mut data = barriers();
        data[1] = 0.;
        assert_eq!(solve(&data).unwrap(), [3., 0., 0., 1., 0., -1., 0.])
    }
    #[test]
    fn keepout_applies_on_both_layers() {
        let mut data = barriers();
        data.extend([
            -36., 2., 4., 0., 0., 100., 0., 100., 100., 0., 100., 4., 46., 2., 54., 2., 54., 98.,
            46., 98.,
        ]);
        assert_eq!(solve(&data).unwrap()[5], -1.)
    }
    #[test]
    fn bad_options_invalid_pads_and_trailing_data() {
        for (i, v) in [
            (0, 0.),
            (0, 25.),
            (1, 2.),
            (8, f64::NAN),
            (11, f64::INFINITY),
        ] {
            let mut raw = barriers();
            raw[i] = v;
            assert!(solve(&raw).is_none());
        }
        let mut data = barriers();
        data.push(1.);
        assert!(solve(&data).is_none())
    }
}
