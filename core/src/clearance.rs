//! Continuous copper geometry. The search grid is not used for sign-off.
//! Packet: entry count, then ax,ay,bx,by, class (F, B, THT, via), net.
use crate::Input;
const RADII: [f64; 4] = [0.7, 0.7, 3.4, 1.6];
const GAP: f64 = 0.9;
const MAX_DISTANCE: f64 = 7.7;
const MAX_PAIRS: usize = 2048;
#[derive(Clone, Copy)]
struct Point(f64, f64);
impl Point {
    fn take(input: &mut Input) -> Option<Self> {
        let p = Point(input.number()?, input.number()?);
        (p.0.abs() <= 1e8 && p.1.abs() <= 1e8).then_some(p)
    }
    fn sub(self, p: Point) -> Point {
        Point(self.0 - p.0, self.1 - p.1)
    }
    fn dot(self, p: Point) -> f64 {
        self.0 * p.0 + self.1 * p.1
    }
    fn cross(self, p: Point) -> f64 {
        self.0 * p.1 - self.1 * p.0
    }
}
struct Edge {
    id: usize,
    a: Point,
    b: Point,
    d: Point,
    left: f64,
    right: f64,
    top: f64,
    bottom: f64,
    kind: usize,
    net: usize,
}
impl Edge {
    fn distance2(&self, p: Point) -> f64 {
        let v = p.sub(self.a);
        let f = (self.d.dot(v) / self.d.dot(self.d).max(1e-22)).clamp(0., 1.);
        let rest = Point(v.0 - f * self.d.0, v.1 - f * self.d.1);
        rest.dot(rest)
    }
    fn straddles(&self, t: &Self) -> bool {
        self.d.cross(t.a.sub(self.a)) * self.d.cross(t.b.sub(self.a)) < 0.
    }
    fn conflict(&self, t: &Self) -> bool {
        if self.kind < 2 && t.kind < 2 && self.kind != t.kind {
            return false;
        }
        // Allow branches and pads on the same net to touch copper. Separate
        // physical holes still require an annular gap even on a shared net.
        if self.net == t.net && (self.kind < 2 || t.kind < 2) {
            return false;
        }
        // The editor reserves 1 unit copper-to-copper for two traces.
        let distance = if self.kind < 2 && t.kind < 2 {
            2.4
        } else {
            RADII[self.kind] + RADII[t.kind] + GAP
        };
        if self.bottom + distance < t.top || t.bottom + distance < self.top {
            return false;
        }
        let d2 = distance * distance - 1e-8;
        self.straddles(t) && t.straddles(self)
            || self.distance2(t.a) < d2
            || self.distance2(t.b) < d2
            || t.distance2(self.a) < d2
            || t.distance2(self.b) < d2
    }
}
pub(crate) fn check(input: &mut Input) -> Option<Vec<f64>> {
    let n = input.index(60000)?;
    if input.0.len() != 6 * n {
        return None;
    }
    let mut edges = Vec::with_capacity(n);
    for id in 0..n {
        let a = Point::take(input)?;
        let b = Point::take(input)?;
        let kind = input.index(3)?;
        let net = input.index(60000)?;
        if kind >= 2 && (a.0 != b.0 || a.1 != b.1) {
            return None;
        }
        edges.push(Edge {
            id,
            a,
            b,
            d: b.sub(a),
            left: a.0.min(b.0),
            right: a.0.max(b.0),
            top: a.1.min(b.1),
            bottom: a.1.max(b.1),
            kind,
            net,
        })
    }
    edges.sort_by(|a, b| a.left.total_cmp(&b.left));
    let mut out = vec![0.];
    let mut remaining = 3_000_000usize;
    for (i, a) in edges.iter().enumerate() {
        for b in &edges[i + 1..] {
            if a.right + MAX_DISTANCE < b.left {
                break;
            }
            remaining = remaining.checked_sub(1)?;
            if a.conflict(b) {
                if out.len() > 2 * MAX_PAIRS {
                    out[0] = 1.;
                    return Some(out);
                }
                out.extend([a.id as f64, b.id as f64]);
            }
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn hit(first: [f64; 6], second: [f64; 6]) -> bool {
        let mut raw = vec![2.];
        raw.extend(first);
        raw.extend(second);
        check(&mut Input(raw.iter())).unwrap().len() == 3
    }
    #[test]
    fn diagonal_layer_and_net() {
        let a = [-10., -10., 20., 20., 0., 1.];
        let b = [-15., 12., 10., -13., 0., 2.];
        assert!(hit(a, b));
        let mut c = b;
        c[4] = 1.;
        assert!(!hit(a, c));
        c = b;
        c[5] = 1.;
        assert!(!hit(a, c));
    }
    #[test]
    fn annular_and_copper_edges() {
        for (k, l, limit) in [
            (0., 0., 2.4),
            (1., 3., 3.2),
            (0., 2., 5.),
            (3., 3., 4.1),
            (3., 2., 5.9),
            (2., 2., 7.7),
        ] {
            let a = [0., 0., 0., 0., k, 1.];
            let mut b = [0., limit, 0., limit, l, 2.];
            assert!(!hit(a, b));
            b[1] -= 1e-4;
            b[3] = b[1];
            assert!(hit(a, b));
            b[5] = 1.;
            assert_eq!(hit(a, b), k >= 2. && l >= 2.);
        }
    }
    #[test]
    fn via_blocks_both_layers() {
        let via = [3., 5., 3., 5., 3., 0.];
        for layer in [0., 1.] {
            assert!(hit(via, [-5., 5., 8., 5., layer, 1.]));
        }
    }
    #[test]
    fn malformed_packets_do_not_report_clean() {
        for p in [
            vec![1.],
            vec![0., 1.],
            vec![1., f64::NAN, 0., 0., 0., 1., 1.],
            vec![1., 1., 1., 0., 0., 3., 1.],
            vec![1., 1., 1., 1., 1., 4., 1.],
        ] {
            assert!(check(&mut Input(p.iter())).is_none())
        }
    }
}
