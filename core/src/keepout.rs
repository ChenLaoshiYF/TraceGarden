//! Geometric screening of explicit EAGLE restrict regions against copper.
//! All positions are in the same board frame (mm). Oblong lands and traces
//! are capsules; a rectangle has two independent local axes.
use crate::Input;
type V = [f64; 2];
fn sub(a: V, b: V) -> V {
    [a[0] - b[0], a[1] - b[1]]
}
fn dot(a: V, b: V) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}
fn cross(a: V, b: V) -> f64 {
    a[0] * b[1] - a[1] * b[0]
}
fn norm(a: V) -> f64 {
    dot(a, a).sqrt()
}
fn point(a: V, b: V, u: f64) -> V {
    [a[0] + u * b[0], a[1] + u * b[1]]
}
fn distance(p: V, a: V, b: V) -> f64 {
    let u = sub(p, a);
    let v = sub(b, a);
    let k = dot(u, v) / dot(v, v).max(1e-22);
    norm(point(u, v, -k.clamp(0., 1.)))
}
fn between(a: V, b: V, c: V, d: V) -> f64 {
    let first = sub(b, a);
    let next = sub(d, c);
    if cross(first, sub(c, a)) * cross(first, sub(d, a)) < 0.
        && cross(next, sub(a, c)) * cross(next, sub(b, c)) < 0.
    {
        return 0.;
    }
    distance(a, c, d)
        .min(distance(b, c, d))
        .min(distance(c, a, b))
        .min(distance(d, a, b))
}
#[derive(Copy, Clone)]
struct Rect {
    p: V,
    x: V,
    y: V,
    w: f64,
    h: f64,
}
impl Rect {
    fn corners(self) -> [V; 4] {
        let corner = |x, y| point(point(self.p, self.x, self.w * x), self.y, self.h * y);
        [
            corner(-1., -1.),
            corner(1., -1.),
            corner(1., 1.),
            corner(-1., 1.),
        ]
    }
    fn contains(self, p: V) -> bool {
        let d = sub(p, self.p);
        dot(d, self.x).abs() <= self.w && dot(d, self.y).abs() <= self.h
    }
    fn meets(self, b: Self) -> bool {
        [self.x, self.y, b.x, b.y].into_iter().all(|n| {
            let limit = |r: Self| dot(r.x, n).abs() * r.w + dot(r.y, n).abs() * r.h;
            dot(sub(self.p, b.p), n).abs() <= limit(self) + limit(b) + 1e-8
        })
    }
    fn capsule(self, p: V, q: V, r: f64) -> bool {
        if self.contains(p) || self.contains(q) {
            return true;
        }
        let c = self.corners();
        (0..4).any(|j| between(p, q, c[j], c[(j + 1) % 4]) <= r + 1e-8)
    }
}
#[derive(Clone, Copy)]
enum Area {
    Box(Rect),
    Stroke(V, V, f64),
}
struct Shape {
    layer: usize,
    area: Area,
    p: V,
    r: f64,
}
impl Shape {
    fn parse(t: &mut Input) -> Option<Self> {
        let kind = t.index(1)?;
        let layer = t.index(7)?;
        let value = |t: &mut Input| t.number().filter(|v| v.abs() < 1e6);
        let a = [value(t)?, value(t)?];
        let b = [value(t)?, value(t)?];
        let m = value(t)?;
        if layer == 0 {
            return None;
        }
        if kind == 0 {
            if m < 0. {
                return None;
            }
            Some(Self {
                layer,
                area: Area::Stroke(a, b, m),
                p: point(a, sub(b, a), 0.5),
                r: norm(sub(b, a)) * 0.5 + m,
            })
        } else {
            if b[0] <= 0. || b[1] <= 0. {
                return None;
            }
            let (s, c) = m.to_radians().sin_cos();
            let rect = Rect {
                p: a,
                x: [c, s],
                y: [-s, c],
                w: b[0] * 0.5,
                h: b[1] * 0.5,
            };
            Some(Self {
                layer,
                area: Area::Box(rect),
                p: a,
                r: norm(b) * 0.5,
            })
        }
    }
    fn hit(&self, b: &Self) -> bool {
        if self.layer & b.layer == 0 {
            return false;
        }
        let d = sub(self.p, b.p);
        if dot(d, d) > (self.r + b.r + 1e-8).powi(2) {
            return false;
        }
        use Area::*;
        match (self.area, b.area) {
            (Box(a), Box(b)) => a.meets(b),
            (Box(a), Stroke(p, q, r)) | (Stroke(p, q, r), Box(a)) => a.capsule(p, q, r),
            (Stroke(a, b, r), Stroke(c, d, s)) => between(a, b, c, d) <= r + s + 1e-8,
        }
    }
}
// Packet: limit count, copper count; limits then copper.
// kind 0: mask, x, y, x2, y2, radius; kind 1: mask, cx, cy, width, height, angle.
// Bits 1 = front copper, 2 = back copper, 4 = via. No solder-mask inference.
pub(super) fn audit(t: &mut Input) -> Option<Vec<f64>> {
    let n = t.index(4096)?;
    let m = t.index(50000)?;
    if t.0.len() != 7 * (n + m) || n * m > 12_000_000 {
        return None;
    }
    let limits = (0..n)
        .map(|_| Shape::parse(t))
        .collect::<Option<Vec<_>>>()?;
    let mut out = vec![0.];
    for id in 0..m {
        let part = Shape::parse(t)?;
        for (i, k) in limits.iter().enumerate() {
            if k.hit(&part) {
                out[0] += 1.;
                if out[0] <= 10000. {
                    out.extend([i as f64, id as f64])
                }
            }
        }
    }
    Some(out)
}
#[cfg(test)]
mod tests {
    #[test]
    fn rotated_strip_and_via_only() {
        let r = crate::compute(
            26,
            &[
                2., 4., 1., 1., 0., 0., 4., 0.2, 45., 0., 4., 0., 0., 0., 0., 1., 1., 1., 1., 1.,
                0.2, 0.3, 90., 0., 2., 0., 0., 1., 1., 0.1, 0., 7., 0., 0., 0., 0., 0.3, 1., 1.,
                1., -1., 0.2, 0.2, 45.,
            ],
        )
        .unwrap();
        assert_eq!(r, [3., 0., 0., 0., 2., 1., 2.]);
    }
    #[test]
    fn capsule_crossing_is_not_an_endpoint_test() {
        let r = crate::compute(
            26,
            &[
                1., 3., 0., 1., -1., 0., 1., 0., 0.1, 0., 1., 0., -2., 0., 2., 0.1, 0., 1., 1.2,
                0.2, 2., 0.2, 0.15, 1., 1., 0., 0., 0.5, 0.5, 90.,
            ],
        )
        .unwrap();
        assert_eq!(r, [2., 0., 0., 0., 2.]);
        assert!(crate::compute(26, &[1., 0., 1., 0., 0., 0., 1., 1., 0.]).is_none())
    }
}
