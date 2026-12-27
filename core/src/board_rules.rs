//! EAGLE import checks on the source geometry, in mm. These are not
//! interchangeable with the editor's routing checks on a derived layout.
use crate::Input;
use std::collections::BTreeMap;

fn mm(input: &mut Input) -> Option<f64> {
    let x = input.number()?;
    ((0.0..=1000.).contains(&x)).then_some(x)
}
// Packet: min width, drill, via annulus, hole separation; track count,
// hole count; widths; each hole has x,y,drill,diameter and is_via.
// Output: total number of findings then up to 10k records of
// code, index, other-index, measured value, limit.
pub(super) fn audit(input: &mut Input) -> Option<Vec<f64>> {
    let width = mm(input)?;
    let drill = mm(input)?;
    let ring = mm(input)?;
    let clearance = mm(input)?;
    let wires = input.index(60000)?;
    let holes = input.index(32000)?;
    if input.0.len() != wires + holes * 5 {
        return None;
    }
    let mut out = vec![0.];
    let mut check = |code: usize, a: usize, b: usize, actual: f64, min: f64| {
        if actual + 1e-6 < min {
            out[0] += 1.;
            if out[0] <= 10000. {
                out.extend([code as f64, a as f64, b as f64, actual, min]);
            }
        }
    };
    for i in 0..wires {
        check(1, i, i, mm(input)?, width);
    }
    let mut data = Vec::with_capacity(holes);
    let mut max = 0.001;
    for i in 0..holes {
        let x = input.number()?;
        let y = input.number()?;
        let d = mm(input)?;
        let dia = mm(input)?;
        let via = input.index(1)? != 0;
        if !(x.abs() <= 1e6 && y.abs() <= 1e6 && d > 0.) {
            return None;
        }
        check(2, i, i, d, drill);
        if via {
            check(3, i, i, (dia - d) * 0.5, ring);
        }
        max = f64::max(max, d);
        data.push((x, y, d));
    }
    let cell = max + clearance;
    let mut bins: BTreeMap<(i64, i64), Vec<usize>> = BTreeMap::new();
    let mut visits = 0usize;
    if clearance > 0. {
        for (i, &(x, y, d)) in data.iter().enumerate() {
            let (a, b) = ((x / cell).floor() as i64, (y / cell).floor() as i64);
            for u in a - 1..=a + 1 {
                for v in b - 1..=b + 1 {
                    if let Some(set) = bins.get(&(u, v)) {
                        visits += set.len();
                        if visits > 2_000_000 {
                            return None;
                        }
                        for &j in set {
                            let (xx, yy, dd) = data[j];
                            check(4, j, i, (xx - x).hypot(yy - y) - (d + dd) * 0.5, clearance);
                        }
                    }
                }
            }
            bins.entry((a, b)).or_default().push(i);
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    #[test]
    fn width_drill_annulus_separation_and_different_pad_rule() {
        let r = crate::compute(
            24,
            &[
                0.1524, 0.2, 0.1, 0.17, 2., 2., 0.1523999, 0.1, -0.01, 0., 0.19, 0.34, 1., 0.2, 0.,
                0.21, 0.3, 0.,
            ],
        )
        .unwrap();
        assert_eq!(r[0], 4.);
        let codes: Vec<_> = r[1..].chunks_exact(5).map(|v| v[0] as usize).collect();
        assert_eq!(codes, vec![1, 2, 3, 4]);
        assert!((r[19] - 0.01).abs() < 1e-12);
    }
    #[test]
    fn exact_hole_limits_and_malformed_input() {
        let mut input = [
            0.1, 0.2, 0.1, 0.1, 0., 2., 0., 0., 0.2, 0.4, 1., 0., 0.3, 0.2, 0.4, 1.,
        ];
        assert_eq!(crate::compute(24, &input).unwrap(), vec![0.]);
        input[8] = f64::NAN;
        assert!(crate::compute(24, &input).is_none());
        assert!(crate::compute(24, &input[..9]).is_none());
    }
}
