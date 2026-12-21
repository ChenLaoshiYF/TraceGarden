//! Generate one length-tuning candidate in the local frame of a straight trace.
//! Units match the board, i.e. 0.254 mm per unit. A lobe has four 45° ramps.
//! Pad/trace/edge checks are still needed on the full, transformed geometry.
use crate::Input;

pub fn tune(input: &mut Input) -> Option<Vec<f64>> {
    let mut value = || input.number().filter(|v| v.is_finite() && v.abs() <= 1e6);
    let (x0, y0, x1, y1) = (value()?, value()?, value()?, value()?);
    let (extra, pitch, limit) = (value()?, value()?, value()?);
    let n = input.index(64)?;
    let side = 1.0 - 2.0 * input.index(1)? as f64;
    let length = (x1 - x0).hypot(y1 - y0);
    let span = pitch * (n as f64 - 0.5);
    if extra <= 0. || pitch < 8. || limit <= 0. || n == 0 || span + 10. > length {
        return None;
    }
    let delta = extra / n as f64;
    let ramp = (pitch / 16.).min(delta / (4. * (std::f64::consts::SQRT_2 - 1.)));
    let h = delta * 0.5 + (4. - 2. * std::f64::consts::SQRT_2) * ramp;
    if h > limit + 1e-9 {
        return None;
    }
    let (dx, dy) = ((x1 - x0) / length, (y1 - y0) / length);
    let mut points = Vec::with_capacity(16 * n);
    for i in 0..n {
        let start = (length - span) / 2. + i as f64 * pitch;
        let end = start + pitch / 2.;
        let mut push = |u: f64, v: f64| {
            points.push(x0 + u * dx - side * v * dy);
            points.push(y0 + u * dy + side * v * dx);
        };
        push(start, 0.);
        push(start + ramp, ramp);
        if h > 2. * ramp + 1e-10 {
            push(start + ramp, h - ramp);
        }
        push(start + 2. * ramp, h);
        push(end - 2. * ramp, h);
        push(end - ramp, h - ramp);
        if h > 2. * ramp + 1e-10 {
            push(end - ramp, ramp);
        }
        push(end, 0.);
    }
    Some(points)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arbitrary_orientation_and_sub_pitch_lengths() {
        for side in [0., 1.] {
            for extra in [0.05, 1., 5., 32., 75.] {
                let args = [10., 10., -50., 90., extra, 16., 20., 3., side];
                let output = tune(&mut Input(args.iter())).unwrap();
                let mut old = (10., 10.);
                let mut total = 0.;
                for p in output.chunks_exact(2).chain([&[-50., 90.][..]]) {
                    let d = (p[0] - old.0).hypot(p[1] - old.1);
                    assert!(d > 1e-8);
                    total += d;
                    old = (p[0], p[1]);
                }
                assert!((total - 100. - extra).abs() < 1e-8);
            }
        }
    }

    #[test]
    fn reject_impossible_tuning() {
        for (extra, pitch, limit, count) in [
            (5., 20., 10., 0.),
            (10., 20., 2., 1.),
            (2., 20., 8., 8.),
            (1., 2., 8., 2.),
            (f64::NAN, 16., 10., 1.),
        ] {
            let args = [0., 0., 100., 0., extra, pitch, limit, count, 1.];
            assert!(tune(&mut Input(args.iter())).is_none());
        }
    }
}
