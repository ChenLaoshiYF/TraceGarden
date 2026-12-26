//! Board-space geometry at 16 drawing units per 2.54 mm pitch.
//! Read the real socket positions, including translated and gapped rail strips.
//! Each body is specified in local coordinates, then rotated about its origin.
use crate::Input;

use crate::fritzing::MAX_HOLES;
const MAX_PINS: usize = 1200;
fn point(i: &mut Input<'_>) -> Option<f64> {
    i.number().filter(|x| x.abs() <= 10_000_000.)
}
#[derive(Clone, Copy)]
struct Socket {
    x: f64,
    y: f64,
    slot: usize,
}
fn sockets(i: &mut Input<'_>, n: usize) -> Option<Vec<Socket>> {
    let mut a = Vec::with_capacity(n);
    for slot in 1..=n {
        a.push(Socket {
            x: point(i)?,
            y: point(i)?,
            slot,
        });
    }
    Some(a)
}

/// Per hole, return 0 for an exposed socket or the 1-based body number.
/// Bounds are inclusive. A lead is accounted for separately from the body.
/// The sort is local to this query so translated boards can overlap in X.
pub(super) fn coverage(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(MAX_HOLES)?;
    let count = input.index(4096)?;
    let mut holes = sockets(input, n)?;
    holes.sort_unstable_by(|a, b| a.x.total_cmp(&b.x));
    let mut out = vec![0.; n + 1];
    out[0] = n as f64;
    for body in 1..=count {
        let x = point(input)?;
        let y = point(input)?;
        let turn = point(input)?;
        let left = point(input)?;
        let right = point(input)?;
        let top = point(input)?;
        let bottom = point(input)?;
        if left > right || top > bottom {
            return None;
        }
        // Rotation is measured in quarter turns. Rectangles with a skewed
        // axial part are tested in the component's own frame.
        let (s, c) = if turn.fract() == 0. {
            match (turn as i32).rem_euclid(4) {
                0 => (0., 1.),
                1 => (1., 0.),
                2 => (0., -1.),
                _ => (-1., 0.),
            }
        } else {
            (turn * std::f64::consts::FRAC_PI_2).sin_cos()
        };
        let half = c.abs() * left.abs().max(right.abs()) + s.abs() * top.abs().max(bottom.abs());
        let first = holes.partition_point(|h| h.x < x - half - 1e-8);
        for h in &holes[first..] {
            if h.x > x + half + 1e-8 {
                break;
            }
            let u = (h.x - x) * c + (h.y - y) * s;
            let v = (h.y - y) * c - (h.x - x) * s;
            if u >= left - 1e-8
                && u <= right + 1e-8
                && v >= top - 1e-8
                && v <= bottom + 1e-8
                && out[h.slot] == 0.
            {
                out[h.slot] = body as f64;
            }
        }
    }
    (input.0.len() == 0).then_some(out)
}

/// Snap the entire lead pattern, not just pin one. Compare small translations
/// of the nearest lead. Prefer all leads seated; do not jump past a socket
/// selected within a quarter pitch, even if it is occupied. The release
/// transaction reports occupied sockets instead of stealing or moving plugs.
pub(super) fn snap(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(MAX_HOLES)?;
    let count = input.index(MAX_PINS)?;
    if count == 0 {
        return None;
    }
    let holes = sockets(input, n)?;
    let mut pins = Vec::with_capacity(count);
    for _ in 0..count {
        pins.push((point(input)?, point(input)?));
    }
    if input.0.len() != 0 {
        return None;
    }
    let (px, py) = pins[0];
    let mut nearest = 14. * 14.;
    let mut choices = Vec::with_capacity(4);
    for h in &holes {
        let dx = h.x - px;
        let dy = h.y - py;
        let d = dx * dx + dy * dy;
        if d < 14. * 14. {
            if choices.len() >= 16 {
                return None;
            }
            if d < nearest {
                nearest = d;
            }
            choices.push((dx, dy, d));
        }
    }
    if choices.is_empty() {
        return Some(vec![0., 0., 0., 0.]);
    }
    let mut best = (0., 0., 0usize, f64::INFINITY);
    // Search in X order only for patterns with alternatives or several pins.
    let mut lookup = holes;
    if count > 1 {
        lookup.sort_unstable_by(|a, b| a.x.total_cmp(&b.x));
    }
    for (dx, dy, d) in choices {
        if nearest <= 16. && d > nearest {
            continue;
        }
        let mut seats = 1usize;
        for &(x, y) in &pins[1..] {
            let target = x + dx;
            let start = lookup.partition_point(|h| h.x < target - 1e-7);
            for h in &lookup[start..] {
                if h.x > target + 1e-7 {
                    break;
                }
                if (h.y - y - dy).abs() < 1e-7 {
                    seats += 1;
                    break;
                }
            }
        }
        if seats > best.2 || seats == best.2 && d < best.3 {
            best = (dx, dy, seats, d);
        }
    }
    Some(vec![count as f64, best.0, best.1, best.2 as f64])
}

/// Straight-line distance between a pair of formed through-hole leads.
/// Inputs: package (0 MRS25, 1 DO-35), available lead in mm, two positions.
/// 7 mm per side is a configurable design allowance in this model, not a
/// datasheet minimum bend radius. A vertical resistor uses one long return.
pub(super) fn form(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let device = input.index(1)?;
    let lead = point(input)?;
    let x0 = point(input)?;
    let y0 = point(input)?;
    let x1 = point(input)?;
    let y1 = point(input)?;
    if input.0.len() != 0 {
        return None;
    }
    let dx = x1 - x0;
    let dy = y1 - y0;
    let span = dx.hypot(dy) / 16.;
    let mm = span * 2.54;
    let (body, max) = if device == 0 { (6.5, 28.) } else { (3.4, 25.4) };
    // Diagonal placements can fall between the integer pitch rows.
    // Stand an axial resistor up whenever the horizontal body and bends
    // cannot fit. Its return lead must still meet the full length budget.
    let vertical = device == 0 && mm < body + 3. - 1e-9;
    let needed = 7.
        + if vertical {
            body + mm
        } else {
            (mm - body) / 2.
        };
    let code = if span < 1. - 1e-9 {
        1.
    } else if !vertical && mm < body + 3. - 1e-9 {
        2.
    } else if lead <= 7. || lead > max || needed > lead + 1e-9 {
        3.
    } else {
        0.
    };
    Some(vec![
        1.,
        code,
        span,
        mm,
        needed,
        (x0 + x1) * 0.5,
        (y0 + y1) * 0.5,
        if vertical { 1. } else { 0. },
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn led_rotates_about_seated_leads() {
        for (turn, expected) in [
            (0, [1., 0., 0., 0.]),
            (1, [0., 1., 0., 0.]),
            (2, [0., 0., 1., 0.]),
            (3, [0., 0., 0., 1.]),
        ] {
            let a = [
                4.,
                1.,
                213.,
                87.,
                229.,
                103.,
                213.,
                119.,
                197.,
                103.,
                213.,
                103.,
                turn as f64,
                -8.,
                8.,
                -50.,
                -1.,
            ];
            assert_eq!(&coverage(&mut Input(a.iter())).unwrap()[1..], expected);
        }
    }
    #[test]
    fn first_cover_and_real_translated_positions() {
        let a = [
            4., 2., -35., 92., -19., 92., -3., 92., 13., 92., -19., 92., 0., -16., 16., -4., 4.,
            -3., 92., 0., -16., 16., -4., 4.,
        ];
        assert_eq!(
            coverage(&mut Input(a.iter())).unwrap(),
            [4., 1., 1., 1., 2.]
        );
        assert!(coverage(&mut Input(a[0..22].iter())).is_none());
    }
    #[test]
    fn snap_all_pins_but_honor_deliberate_placement() {
        let mut a = [3., 2., 0., 0., 16., 0., 32., 0., 7., 0., -9., 0.];
        assert_eq!(snap(&mut Input(a.iter())).unwrap(), [2., 9., 0., 2.]);
        a[8] = 2.;
        a[10] = -14.;
        assert_eq!(snap(&mut Input(a.iter())).unwrap(), [2., -2., 0., 1.]);
        a[8] = 100.;
        assert_eq!(snap(&mut Input(a.iter())).unwrap()[3], 0.);
    }
    #[test]
    fn diagonal_socket_and_lead_length() {
        let a = [
            3., 1., 16., 16., -16., 16., -16., -16., 0., 0., 0.5, -24., 24., -3., 3.,
        ];
        assert_eq!(coverage(&mut Input(a.iter())).unwrap(), [3., 1., 0., 1.]);
        let b = [0., 28., 0., 0., 48., 64.];
        let x = form(&mut Input(b.iter())).unwrap();
        assert!(
            x[1] == 0. && x[2] == 5. && (x[3] - 12.7).abs() < 1e-9 && x[5] == 24. && x[6] == 32.
        );
    }
    #[test]
    fn short_standing_and_overlength_leads() {
        let check = |kind: f64, lead: f64, pitch: f64| {
            form(&mut Input([kind, lead, 0., 0., 16. * pitch, 0.].iter())).unwrap()[1]
        };
        assert_eq!(check(0., 28., 1.), 0.);
        assert_eq!(check(0., 28., 3.023), 0.);
        assert_eq!(check(0., 18., 3.023), 3.);
        let v = form(&mut Input([0.,28.,0.,0.,6.,48.].iter())).unwrap();
        assert_eq!((v[1],v[7]),(0.,1.));
        assert_eq!(check(0., 12., 1.), 3.);
        assert_eq!(check(0., 28., 19.), 0.);
        assert_eq!(check(0., 28., 20.), 3.);
        assert_eq!(check(1., 25.4, 2.), 2.);
        assert_eq!(check(1., 25.4, 3.), 0.);
        assert_eq!(check(1., 25.4, 16.), 3.);
    }
    #[test]
    fn invalid_geometry() {
        assert!(snap(&mut Input([0., 0.].iter())).is_none());
        assert!(coverage(&mut Input([1., 0., f64::NAN, 0.].iter())).is_none());
        assert!(coverage(&mut Input([0., 1., 0., 0., 1., 4., 3., 2., 3.].iter())).is_none());
    }
}
