//! Row-pivoted LU for short, dense MNA systems. Factor once when sources or
//! history change the RHS but the circuit's small-signal matrix stays fixed.
use crate::Input;

pub(super) struct Lu {
    a: Vec<f64>,
    pivots: Vec<usize>,
}

impl Lu {
    pub(super) fn factor(mut a: Vec<f64>, n: usize) -> Option<Self> {
        if a.len() != n * n || !a.iter().all(|v| v.is_finite()) {
            return None;
        }
        let mut pivots = Vec::with_capacity(n);
        for j in 0..n {
            let mut k = j;
            for i in j + 1..n {
                if a[i * n + j].abs() > a[k * n + j].abs() {
                    k = i;
                }
            }
            if k != j {
                for i in 0..n {
                    a.swap(j * n + i, k * n + i);
                }
            }
            pivots.push(k);
            let (top, tail) = a.split_at_mut((j + 1) * n);
            let pivot = &top[j * n..];
            let d = pivot[j];
            if !d.is_finite() || d.abs() < 1e-15 {
                return None;
            }
            for row in tail.chunks_exact_mut(n) {
                if row[j] == 0.0 {
                    continue;
                }
                let scale = row[j] / d;
                row[j] = scale;
                for (cell, factor) in row[j + 1..].iter_mut().zip(&pivot[j + 1..]) {
                    *cell -= scale * factor;
                }
            }
        }
        Some(Self { a, pivots })
    }
    pub(super) fn solve(&self, b: &mut [f64]) -> Option<()> {
        let n = self.pivots.len();
        if b.len() != n {
            return None;
        }
        for (j, &p) in self.pivots.iter().enumerate() {
            b.swap(j, p);
        }
        for i in 0..n {
            let mut s = b[i];
            for (v, x) in self.a[i * n..i * n + i].iter().zip(&b[..i]) {
                s -= v * x;
            }
            b[i] = s;
        }
        for i in (0..n).rev() {
            let mut s = b[i];
            let row = &self.a[i * n..(i + 1) * n];
            for (v, x) in row[i + 1..].iter().zip(&b[i + 1..]) {
                s -= v * x;
            }
            b[i] = s / row[i];
            if !b[i].is_finite() {
                return None;
            }
        }
        Some(())
    }
}

// ABI for signal analyses. An augmented matrix is passed row by row.
pub(super) fn linear(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(384)?;
    if input.0.len() != n * (n + 1) {
        return None;
    }
    let mut a = Vec::with_capacity(n * n);
    let mut b = Vec::with_capacity(n);
    for _ in 0..n {
        a.extend(input.0.by_ref().take(n).copied());
        b.push(input.number()?);
    }
    if Lu::factor(a, n).and_then(|lu| lu.solve(&mut b)).is_none() {
        return Some(vec![1.0]);
    }
    b.insert(0, 0.0);
    Some(b)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pivot_again_after_first_elimination() {
        let a = vec![0., 0., 3., 1., 1., 0., 3., 1., 2.];
        let lu = Lu::factor(a, 3).unwrap();
        for target in [[-1., 2., 4.], [3., -2., 1.], [12., 0., -10.]] {
            let [x, y, z] = target;
            let mut b = [3. * z, x + y, 3. * x + y + 2. * z];
            lu.solve(&mut b).unwrap();
            assert!(b.iter().zip(target).all(|(v, w)| (v - w).abs() < 1e-12));
        }
    }
    #[test]
    fn reject_invalid_and_singular() {
        assert!(Lu::factor(vec![1., 2., 2., 4.], 2).is_none());
        assert!(Lu::factor(vec![f64::INFINITY], 1).is_none());
        assert!(linear(&mut Input([1., 1.].iter())).is_none());
        assert_eq!(linear(&mut Input([1., 0., 5.].iter())), Some(vec![1.]));
    }
}
