//! Spectral measurements and normalized, zero-extended lag correlation.
//! Scope samples are SI values. Nulls must be handled by the caller and
//! cannot silently turn into zero-valued observations.
use super::Input;
use std::f64::consts::TAU;

fn series(input: &mut Input, count: usize) -> Option<Vec<f64>> {
    (0..count)
        .map(|_| {
            let x = input.number()?;
            (x.is_finite() && x.abs() <= 1e100).then_some(x)
        })
        .collect()
}

fn fft(x: &mut [(f64, f64)]) {
    let n = x.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            x.swap(i, j);
        }
    }
    let mut length = 2;
    while length <= n {
        let (sin, cos) = (-TAU / length as f64).sin_cos();
        for block in x.chunks_exact_mut(length) {
            let (left, right) = block.split_at_mut(length / 2);
            let (mut wr, mut wi) = (1., 0.);
            for (a, b) in left.iter_mut().zip(right.iter_mut()) {
                let (re, im) = (b.0 * wr - b.1 * wi, b.0 * wi + b.1 * wr);
                *b = (a.0 - re, a.1 - im);
                *a = (a.0 + re, a.1 + im);
                (wr, wi) = (wr * cos - wi * sin, wr * sin + wi * cos);
            }
        }
        length *= 2;
    }
}

// n, window (0 rectangular, 1 periodic Hann), subtract mean, samples.
// Returns padded n, mean, then amplitude/phase pairs from DC through Nyquist.
pub(crate) fn spectrum(input: &mut Input) -> Option<Vec<f64>> {
    let n = input.index(32768)?;
    let window = input.index(1)?;
    let remove = input.index(1)? != 0;
    if n < 8 || input.0.len() != n {
        return None;
    }
    let data = series(input, n)?;
    let len = n.next_power_of_two();
    let mean = data.iter().sum::<f64>() / n as f64;
    let mut buf = vec![(0., 0.); len];
    let mut gain = 0.;
    for (i, v) in data.iter().enumerate() {
        let w = if window == 0 {
            1.
        } else {
            0.5 - 0.5 * (TAU * i as f64 / n as f64).cos()
        };
        buf[i].0 = if remove { *v - mean } else { *v } * w;
        gain += w;
    }
    fft(&mut buf);
    let mut out = vec![len as f64, mean];
    for (i, &(re, im)) in buf.iter().enumerate().take(len / 2 + 1) {
        let scale = if i == 0 || i == len / 2 { 1. } else { 2. };
        out.extend([re.hypot(im) * scale / gain, im.atan2(re)]);
    }
    Some(out)
}

// n, channels, max lag, normalized reference and then a block per channel.
// Positive lag means the channel follows the reference. Zero extension
// is intentional. Cross-boundary wrap would create spurious correlations.
pub(crate) fn correlate(input: &mut Input) -> Option<Vec<f64>> {
    let n = input.index(32768)?;
    let m = input.index(20)?;
    let radius = input.index(256)?;
    if n < 8
        || m == 0
        || radius >= n
        || input.0.len() != n * (1 + m)
        || m * (2 * radius + 1) * n > 48_000_000
    {
        return None;
    }
    let reference = series(input, n)?;
    let mut result = Vec::with_capacity(m * (2 * radius + 1));
    for _ in 0..m {
        let x = series(input, n)?;
        for k in 0..=2 * radius {
            let skip_x = k.saturating_sub(radius);
            let skip_y = radius.saturating_sub(k);
            let size = n - skip_x - skip_y;
            let mut sum = [0.; 4];
            let (a, b) = (&x[skip_x..skip_x + size], &reference[skip_y..skip_y + size]);
            for (aa, bb) in a.chunks_exact(4).zip(b.chunks_exact(4)) {
                for j in 0..4 {
                    sum[j] += aa[j] * bb[j];
                }
            }
            for j in size - size % 4..size {
                sum[0] += a[j] * b[j];
            }
            result.push(sum.iter().sum());
        }
    }
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn amplitude_phase_and_dc_match_analytic_signal() {
        for length in [128, 512, 8192, 32768] {
            for window in [0., 1.] {
                let mut pkt = vec![length as f64, window, 1.];
                pkt.extend(
                    (0..length)
                        .map(|n| 2. + 1.25 * (TAU * n as f64 * 7. / length as f64 + 0.3).cos()),
                );
                let data = crate::compute(21, &pkt).unwrap();
                assert_eq!(data.len(), length + 4);
                assert!((data[1] - 2.).abs() < 1e-10);
                assert!(data[2].abs() < 1e-10);
                assert!((data[16] - 1.25).abs() < 1e-10);
                assert!((data[17] - 0.3).abs() < 1e-10);
            }
        }
    }
    #[test]
    fn endpoints_and_padded_length() {
        let mut p = vec![12., 0., 0.];
        p.extend([3., 1.].repeat(6));
        let v = crate::compute(21, &p).unwrap();
        assert_eq!(v[0], 16.);
        assert_eq!(v[2], 2.);
        assert_eq!(v[18], 1.);
        p[5] = f64::NAN;
        assert!(crate::compute(21, &p).is_none());
        assert!(crate::compute(21, &p[..7]).is_none());
    }
    #[test]
    fn delay_polarity_edges_and_limits() {
        let mut data = vec![
            8., 2., 3., 0., 0., 1., 0., 0., 0., 0., 0., 0., 0., 0., 0., 0., -1., 0., 0., 1., 0.,
            0., 0., 0., 0., 0., 0.,
        ];
        let out = crate::compute(22, &data).unwrap();
        assert_eq!(out[6], -1.);
        assert_eq!(out[8], 1.);
        assert_eq!(out.iter().filter(|x| **x != 0.).count(), 2);
        data[2] = 8.;
        assert!(crate::compute(22, &data).is_none());
    }
}
