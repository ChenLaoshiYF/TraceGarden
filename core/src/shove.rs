//! Move a bank of parallel straight copper sections away from a round
//! keep-out. Coordinates are millimetres in a local frame with the obstacle
//! centred at the origin and positive Y pointing towards the free side.
//! The caller supplies *all* lanes on the side that cross x=0. A locked
//! lane, insufficient longitudinal room or an initial spacing violation
//! rejects the whole move. The surrounding board still needs normal DRC.
use crate::Input;
type P = [f64; 2];
#[derive(Clone)]
struct Lane {
    index: usize,
    a: f64,
    b: f64,
    y: f64,
    width: f64,
    locked: bool,
    path: Vec<P>,
}
fn dist(p: P, a: P, b: P) -> f64 {
    let x = b[0] - a[0];
    let y = b[1] - a[1];
    let r = x * x + y * y;
    let t = if r > 0. {
        (((p[0] - a[0]) * x + (p[1] - a[1]) * y) / r).clamp(0., 1.)
    } else {
        0.
    };
    (p[0] - a[0] - t * x).hypot(p[1] - a[1] - t * y)
}
fn crossing(a: P, b: P, c: P, d: P) -> bool {
    let cross = |p: P, q: P, r: P| (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    cross(a, b, c) * cross(a, b, d) < 0. && cross(c, d, a) * cross(c, d, b) < 0.
}
fn separation(a: P, b: P, c: P, d: P) -> f64 {
    if crossing(a, b, c, d) {
        0.
    } else {
        dist(a, c, d)
            .min(dist(b, c, d))
            .min(dist(c, a, b))
            .min(dist(d, a, b))
    }
}
fn positive(x: f64, max: f64) -> Option<f64> {
    (x > 0. && x <= max).then_some(x)
}

// Packet: hole radius, copper-to-hole gap, track edge gap, lane count,
// repeated (x origin, x end, centre line y, width, fixed). For an error
// return (status, lane index); on success (0, n, then n * [index, x0, y0,
// ... x3, y3]). Four new points form two 45-degree shoulders per lane.
pub(super) fn plan(input: &mut Input) -> Option<Vec<f64>> {
    let radius = positive(input.number()?, 500.)?;
    let wall = positive(input.number()?, 100.)?;
    let gap = positive(input.number()?, 100.)?;
    let n = input.index(192)?;
    if n == 0 || input.0.len() != 5 * n {
        return None;
    }
    let mut lanes = Vec::with_capacity(n);
    for index in 0..n {
        let a = input.number()?;
        let b = input.number()?;
        let y = input.number()?;
        let width = positive(input.number()?, 100.)?;
        let locked = input.index(1)? == 1;
        if !(a.min(b) <= 0.
            && a.max(b) >= 0.
            && a != b
            && a.abs() <= 1e6
            && b.abs() <= 1e6
            && (0.0..=1e6).contains(&y))
        {
            return None;
        }
        lanes.push(Lane {
            index,
            a,
            b,
            y,
            width,
            locked,
            path: vec![],
        })
    }
    lanes.sort_by(|a, b| a.y.total_cmp(&b.y));
    let reject = |status: f64, i: usize| Some(vec![status, i as f64]);
    let (mut previous_y, mut offset, mut prev_width) = (0., 0., 0.);
    let mut out = vec![0., 0.];
    // Keep a 5 um guard against host file quantisation. Stagger successive
    // shoulders by their swept width. No shared endpoint ever moves.
    for (i, lane) in lanes.iter_mut().enumerate() {
        let required = radius + wall + lane.width * 0.5;
        let pitch = (prev_width + lane.width) * 0.5 + gap;
        let demand = if i > 0 {
            required.max(previous_y + pitch)
        } else {
            required
        };
        let mut new_y = lane.y;
        if demand > lane.y + 1e-7 {
            if lane.locked {
                return reject(1., lane.index);
            }
            new_y = ((demand + 0.005) * 1000.).ceil() / 1000.;
            let delta = new_y - lane.y;
            let reach = (required + 0.005).max(if i == 0 { 0. } else { offset + pitch + 0.005 });
            offset = reach + delta;
            if lane.a.min(lane.b) > -offset - 0.001 || lane.a.max(lane.b) < offset + 0.001 {
                return reject(2., lane.index);
            }
            lane.path = vec![
                [-offset, lane.y],
                [-reach, new_y],
                [reach, new_y],
                [offset, lane.y],
            ];
            if lane.a > lane.b {
                lane.path.reverse()
            }
            out[1] += 1.;
            out.push(lane.index as f64);
            for p in &lane.path {
                out.extend_from_slice(p)
            }
        }
        previous_y = new_y;
        prev_width = lane.width;
        lane.path.insert(0, [lane.a, lane.y]);
        lane.path.push([lane.b, lane.y]);
        if lane
            .path
            .windows(2)
            .any(|w| dist([0., 0.], w[0], w[1]) + 1e-7 < required)
        {
            return reject(3., lane.index);
        }
    }
    for (i, lane) in lanes.iter().enumerate() {
        for other in &lanes[..i] {
            let clearance = gap + 0.5 * (lane.width + other.width);
            for a in lane.path.windows(2) {
                for b in other.path.windows(2) {
                    if separation(a[0], a[1], b[0], b[1]) + 1e-7 < clearance {
                        return reject(4., lane.index);
                    }
                }
            }
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    fn run(a: &[f64]) -> Vec<f64> {
        crate::compute(25, a).unwrap()
    }
    #[test]
    fn actual_header_bank_scans_contacts_and_stops_propagation() {
        let mut p = vec![1.6, 0.6858, 0.1778, 6.];
        for (i, y) in [2.2098, 2.7178, 3.175, 3.683, 4.191, 4.699]
            .iter()
            .enumerate()
        {
            p.extend([-12., 6., *y, if i == 0 { 0.4064 } else { 0.2032 }, 0.])
        }
        let r = run(&p);
        assert_eq!(r[0], 0.);
        assert!(r[1] >= 3. && r[1] < 6.);
        for p in r[2..].chunks_exact(9) {
            assert!((p[3] - p[1] - p[4] + p[2]).abs() < 1e-8);
            assert!(p[4] > p[2] && p[1] < p[3] && p[3] < 0. && p[5] > 0.);
            assert_eq!(p[2], p[8]);
        }
        p[13] = 1.;
        assert_eq!(run(&p), [1., 1.]);
    }
    #[test]
    fn reversed_order_short_segment_and_straight_clear() {
        let mut p = [1., 0.2, 0.15, 1., 6., -7., 0.8, 0.2, 0.];
        let q = run(&p);
        assert!(q[3] > q[5] && q[5] > q[7] && q[7] > q[9]);
        p[4] = 1.;
        assert_eq!(run(&p), [2., 0.]);
        p[6] = 1.3;
        assert_eq!(run(&p), [0., 0.]);
        p[6] = f64::NAN;
        assert!(crate::compute(25, &p).is_none());
        assert!(crate::compute(25, &p[..8]).is_none());
    }
    #[test]
    fn initial_collision_cannot_be_moved_out_of_sight() {
        let r = run(&[
            1., 0.25, 0.2, 2., -10., 10., 1.4, 0.2, 0., -10., 10., 1.55, 0.2, 0.,
        ]);
        assert_eq!(r, [4., 1.])
    }
}
