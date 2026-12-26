//! Breadboard geometry and cable reconstruction for physical Fritzing imports.
//! Connector labels are product-specific. The spring strips, not the printing,
//! define connectivity. Coordinates are in editor units (16 per 0.1 inch).
use crate::Input;

pub(crate) const MAX_HOLES: usize = 12 * 840;
const MAX_SEGMENTS: usize = 20_000;
const MAX_PORTS: usize = 32_000;

#[derive(Clone, Copy)]
struct Board {
    columns: usize,
    rail: usize,
    reversed: bool,
    old_columns: bool,
}

fn board(id: usize) -> Option<Board> {
    // 1 and 2 number J at the top and W on the bottom rail.
    // 3 and 5 start with columns 98 and 99 before column 1.
    let (columns, rail, reversed, old_columns) = match id {
        1 => (30, 25, true, false),
        2 => (63, 50, true, false),
        3 => (64, 50, false, true),
        4 => (17, 0, false, false),
        5 => (32, 25, false, true),
        6 => (23, 20, false, false),
        7 => (20, 0, false, false),
        _ => return None,
    };
    Some(Board {
        columns,
        rail,
        reversed,
        old_columns,
    })
}

/// Records are source row (A-J=0..9, W-Z=10..13), source column,
/// physical row from top, physical column from left (1-based), x, y and
/// conductor. The last argument is a mask of user-selected track breaks.
pub(crate) fn sockets(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let id = input.index(7)?;
    let b = board(id)?;
    let split = input.index(15)?;
    if input.0.len() != 0 {
        return None;
    }
    let rail_rows = if id == 6 { 2 } else { 4 };
    let n = b.columns * 10 + b.rail * rail_rows;
    let mut out = Vec::with_capacity(1 + n * 7);
    out.push(n as f64);
    for j in 0..b.columns {
        let col = if b.old_columns {
            match j {
                0 | 1 => 98 + j,
                _ => j - 1,
            }
        } else {
            j + 1
        };
        for r in 0..10 {
            let row = if b.reversed { 9 - r } else { r };
            let x = 168 + 16 * j;
            let y = 148 + 16 * r + if r >= 5 { 32 } else { 0 };
            let strip = 2 * j + 1 + r / 5;
            out.extend([
                row as f64,
                col as f64,
                r as f64,
                (j + 1) as f64,
                x as f64,
                y as f64,
                strip as f64,
            ]);
        }
    }
    for k in 0..rail_rows {
        let r = if id == 6 { k + 1 } else { k };
        let row = if b.reversed { 13 - r } else { 10 + r };
        let y = if id == 6 {
            [116, 356][k]
        } else {
            [84, 100, 372, 388][k]
        };
        for j in 0..b.rail {
            let steps = j + j / 5 + usize::from(id == 3 && j >= 25);
            let col = steps + if b.reversed { 3 } else { 1 };
            let x =
                168 + match id {
                    1 => 6,
                    6 => 0,
                    _ => 32,
                } + 16 * steps;
            let right = split & (1 << r) != 0 && j >= b.rail / 2;
            let strip = b.columns * 2 + 2 * r + 1 + usize::from(right);
            out.extend([
                row as f64,
                col as f64,
                (10 + r) as f64,
                (j + 1) as f64,
                x as f64,
                y as f64,
                strip as f64,
            ]);
        }
    }
    Some(out)
}

/// A wire instance has two end vertices. A vertex may link directly to a
/// physical port, or to the next segment. Treat a one-sided XML reference
/// the same as a pair of reciprocal references. Never join coincident points.
pub(crate) fn cables(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let count = input.index(MAX_SEGMENTS)?;
    let ports = input.index(MAX_PORTS)?;
    let links = input.index(100_000)?;
    if input.0.len() != 2 * links {
        return None;
    }
    let ends = count * 2;
    let null = ends + ports;
    let mut target = vec![null; ends];
    for _ in 0..links {
        let a = input.index(null.checked_sub(1)?)?;
        let b = input.index(null - 1)?;
        if a == b || a.min(b) >= ends {
            return None;
        }
        for (i, v) in [(a, b), (b, a)] {
            if i >= ends {
                continue;
            }
            if target[i] != null && target[i] != v {
                return None;
            }
            target[i] = v;
        }
    }
    let mut seen = vec![false; count];
    let mut out = Vec::with_capacity(1 + 4 * count);
    out.push(0.);
    let port = |id: usize| {
        if id == null {
            0.
        } else {
            (id - ends + 1) as f64
        }
    };
    for start in 0..ends {
        if target[start] < ends || seen[start / 2] {
            continue;
        }
        let p = out.len();
        out[0] += 1.;
        out.extend([port(target[start]), 0., 0.]);
        let mut i = start;
        loop {
            if seen[i / 2] {
                return None;
            }
            seen[i / 2] = true;
            let step = (i / 2 + 1) as f64;
            out.push(if i % 2 == 0 { step } else { -step });
            i = target[i ^ 1];
            if i >= ends {
                break;
            }
        }
        out[p + 1] = port(i);
        out[p + 2] = (out.len() - p - 3) as f64;
    }
    // Closed loops and ambiguous branches have no unique pair of plugs.
    seen.into_iter().all(|v| v).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::compute;
    use std::collections::BTreeSet;

    #[test]
    fn unique_holes_and_copper() {
        for (i, (holes, groups)) in [
            (400, 64),
            (830, 130),
            (840, 136),
            (170, 34),
            (420, 68),
            (270, 48),
            (200, 40),
        ]
        .iter()
        .enumerate()
        {
            let v = compute(15, &[(i + 1) as f64, if i == 2 { 15. } else { 0. }]).unwrap();
            assert_eq!(v.len(), 1 + 7 * holes);
            let mut ids = BTreeSet::new();
            let mut xy = BTreeSet::new();
            let mut strips = BTreeSet::new();
            for row in v[1..].chunks_exact(7) {
                assert!(ids.insert((row[0] as i32, row[1] as i32)));
                assert!(xy.insert((row[4] as i32, row[5] as i32)));
                strips.insert(row[6] as usize);
            }
            assert_eq!(strips.len(), *groups);
        }
    }

    #[test]
    fn opposite_printing_and_split_rail() {
        let a = compute(15, &[1., 0.]).unwrap();
        assert_eq!(&a[1..7], &[9., 1., 0., 1., 168., 148.]);
        let b = compute(15, &[3., 15.]).unwrap();
        assert_eq!(&b[1..7], &[0., 98., 0., 1., 168., 148.]);
        let left = 1 + 7 * (640 + 24);
        let right = left + 7;
        assert_eq!(b[left + 1], 29.);
        assert_eq!(b[right + 1], 32.);
        assert_ne!(b[left + 6], b[right + 6]);
        let c = compute(15, &[3., 14.]).unwrap();
        assert_eq!(c[left + 6], c[right + 6]);
    }

    #[test]
    fn cable_bends_and_unplugged_tail() {
        // p1 --(1)--> <--(2)-- --(3)--> p2; the fourth wire is open.
        let v = compute(16, &[4., 2., 5., 8., 0., 1., 3., 3., 1., 2., 4., 5., 9.]).unwrap();
        assert_eq!(v, [2., 1., 2., 3., 1., -2., 3., 0., 0., 1., 4.]);
        let b = compute(16, &[1., 1., 1., 2., 1.]).unwrap();
        assert_eq!(b, [1., 0., 1., 1., 1.]);
    }

    #[test]
    fn reject_ambiguous_or_corrupt_geometry() {
        for p in [&[0., 0.][..], &[7., 0., 0.], &[1., 16.]] {
            assert!(compute(15, p).is_none())
        }
        for p in [
            &[2., 0., 2., 0., 3., 1., 2.][..],
            &[1., 2., 2., 0., 2., 0., 3.],
            &[1., 0., 1., 0., 2.],
            &[2., 1., 1.],
            &[0., 0., 1., 0., 0.],
        ] {
            assert!(compute(16, p).is_none());
        }
        assert_eq!(MAX_HOLES, 10080);
    }
}

/// Compute the equivalence classes seen by real pins before and after
/// reconstruction. Extra strip terminals and unconnected open ends exist
/// only on the physical side and must never count as component pins.
pub(crate) fn compare(input: &mut Input<'_>) -> Option<Vec<f64>> {
    use crate::union::Union;
    let common = input.index(16_000)?;
    let mut out = Vec::with_capacity(1 + 2 * common);
    out.push(0.);
    for _ in 0..2 {
        let extra = input.index(20_000)?;
        let edges = input.index(64_000)?;
        let mut uf = Union::new(common + extra);
        for _ in 0..edges {
            let a = input.index((common + extra).checked_sub(1)?)?;
            let b = input.index(common + extra - 1)?;
            uf.join(a, b);
        }
        let mut first = vec![None; common + extra];
        for i in 0..common {
            let root = uf.root(i);
            out.push(*first[root].get_or_insert(i) as f64);
        }
    }
    if input.0.len() != 0 {
        return None;
    }
    out[0] = (0..common)
        .filter(|k| out[1 + k] != out[1 + common + k])
        .count() as f64;
    Some(out)
}

/// Rigid packages keep their pin numbering. Match all contacts against
/// quarter-turn poses. When a package shape isn't in the library return
/// the documented offsets instead, explicitly marked as an imported shape.
/// No scaling or mirroring is applied to a matched library footprint.
pub(crate) fn pose(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(1200)?;
    if n == 0 || input.0.len() != 4 * n {
        return None;
    }
    let mut pts = Vec::with_capacity(n);
    let mut bounds = [
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    ];
    for _ in 0..n {
        let row = [
            input.number()?,
            input.number()?,
            input.number()?,
            input.number()?,
        ];
        if row.iter().any(|x| !x.is_finite() || x.abs() > 1e6) {
            return None;
        }
        bounds[0] = bounds[0].min(row[2]);
        bounds[1] = bounds[1].min(row[3]);
        bounds[2] = bounds[2].max(row[2]);
        bounds[3] = bounds[3].max(row[3]);
        pts.push(row);
    }
    for (r, (c, s)) in [(1., 0.), (0., 1.), (-1., 0.), (0., -1.)]
        .iter()
        .enumerate()
    {
        let delta = |[x, y, a, b]: [f64; 4]| (a - x * c + y * s, b - x * s - y * c);
        let (ox, oy) = delta(pts[0]);
        if pts.iter().all(|p| {
            let (x, y) = delta(*p);
            (x - ox).abs() < 1e-8 && (y - oy).abs() < 1e-8
        }) {
            return Some(vec![1., ox, oy, 90. * r as f64]);
        }
    }
    let x = (bounds[0] + bounds[2]) / 2.;
    let y = (bounds[1] + bounds[3]) / 2.;
    let mut out = vec![0., x, y, 0.];
    for p in pts {
        out.extend([p[2] - x, p[3] - y])
    }
    Some(out)
}

#[cfg(test)]
mod verification {
    use crate::compute;
    #[test]
    fn ignore_extra_hole_and_require_all_real_pins() {
        let a = compute(
            17,
            &[
                4., 0., 2., 0., 1., 2., 3., 2., 4., 3., 4., 4., 2., 1., 5., 5., 0.,
            ],
        )
        .unwrap();
        assert_eq!(a, [0., 0., 0., 2., 2., 0., 0., 2., 2.]);
        let b = compute(
            17,
            &[
                4., 0., 2., 0., 1., 2., 3., 1., 4., 3., 4., 4., 2., 1., 4., 4., 0.,
            ],
        )
        .unwrap();
        assert_eq!(b[0], 2.);
        assert!(compute(17, &[1., 0., 1., 0., 1., 0., 0.]).is_none());
        assert!(compute(17, &[1., 0., 0., 0., 0., 0.]).is_none());
    }
    #[test]
    fn match_rigid_parts_with_asymmetric_pin_order() {
        let r = compute(
            18,
            &[
                3., -16., 0., 100., 84., 0., 0., 100., 100., 16., 0., 100., 116.,
            ],
        )
        .unwrap();
        assert_eq!(r, [1., 100., 100., 90.]);
        let f = compute(18, &[2., -16., 0., 168., 212., 16., 0., 168., 260.]).unwrap();
        assert_eq!(f, [0., 168., 236., 0., 0., -24., 0., 24.]);
        assert!(compute(18, &[1., 0., 0., 0., f64::NAN]).is_none());
    }
}

/// A lead resting in an external female header is a contact, not a copper
/// path that stretches when the device is lifted. Caller supplies both
/// realised positions. This tolerance only absorbs floating-point roundoff.
pub(crate) fn dock(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(16_000)?;
    if input.0.len() != 4 * n {
        return None;
    }
    let mut out = Vec::with_capacity(n + 1);
    out.push(n as f64);
    for _ in 0..n {
        let [x, y, a, b] = [
            input.number()?,
            input.number()?,
            input.number()?,
            input.number()?,
        ];
        if [x, y, a, b].iter().any(|p| !p.is_finite() || p.abs() > 1e7) {
            return None;
        }
        out.push(if (x - a).abs() < 1e-8 && (y - b).abs() < 1e-8 {
            1.
        } else {
            0.
        });
    }
    Some(out)
}
#[test]
fn socket_disconnects_as_soon_as_the_pin_leaves() {
    let v = crate::compute(
        19,
        &[3., 8., 16., 8., 16., 8., 16., 9., 16., 8., 16., 8., 32.],
    )
    .unwrap();
    assert_eq!(v, [3., 1., 0., 0.]);
    assert!(crate::compute(19, &[1., 8., 16., 8., f64::INFINITY]).is_none());
}
