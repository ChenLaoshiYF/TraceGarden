//! Deterministic sparse elimination for large DC operating points.
//! Only actual nonzeros cost storage. The dense solver is faster on tiny islands.
//! Choose a low-degree column, then a partial pivot in it. No change to net
//! identity, component stamps, or the reference potential is necessary.
use std::collections::{BTreeMap, BTreeSet};
use std::ops::{Index, IndexMut};

const MAX_NONZERO: usize = 360_000;
const SINGULAR: u32 = 12;
const LIMIT: u32 = 16;

#[derive(Default, Clone)]
pub(super) struct Row(BTreeMap<usize, f64>);

impl Index<usize> for Row {
    type Output = f64;
    fn index(&self, k: usize) -> &f64 {
        self.0.get(&k).unwrap_or(&0.)
    }
}
impl IndexMut<usize> for Row {
    fn index_mut(&mut self, k: usize) -> &mut f64 {
        self.0.entry(k).or_default()
    }
}

fn debit(budget: &mut usize, n: usize) -> Result<(), u32> {
    *budget = budget.checked_sub(n).ok_or(LIMIT)?;
    Ok(())
}

pub(super) fn solve(mut rows: Vec<Row>, budget: &mut usize) -> Result<Vec<f64>, u32> {
    let n = rows.len();
    let mut columns = vec![BTreeSet::<usize>::new(); n];
    let mut count = 0;
    // Compact copy for a backward-error check in the original equations.
    let mut original = Vec::with_capacity(n);
    for (i, r) in rows.iter_mut().enumerate() {
        r.0.retain(|_, v| *v != 0.);
        count += r.0.len();
        if count > MAX_NONZERO {
            return Err(LIMIT);
        }
        let mut checks = Vec::with_capacity(r.0.len());
        for (&j, &v) in &r.0 {
            if !v.is_finite() || j > n {
                return Err(SINGULAR);
            }
            if j < n {
                columns[j].insert(i);
            }
            checks.push((j, v));
        }
        original.push(checks);
    }
    debit(budget, count * 8 + n * 12)?;
    let mut degrees: BTreeSet<_> = columns
        .iter()
        .enumerate()
        .map(|(j, set)| (set.len(), j))
        .collect();
    let mut order = Vec::with_capacity(n);
    while let Some((degree, col)) = degrees.pop_first() {
        if degree == 0 {
            return Err(SINGULAR);
        }
        debit(budget, degree * 4)?;
        let pending = std::mem::take(&mut columns[col]);
        let pivot = *pending
            .iter()
            .max_by(|&&a, &&b| {
                rows[a][col]
                    .abs()
                    .total_cmp(&rows[b][col].abs())
                    .then_with(|| rows[b].0.len().cmp(&rows[a].0.len()))
            })
            .ok_or(SINGULAR)?;
        let divisor = rows[pivot][col];
        if !divisor.is_finite() || divisor.abs() < 1e-15 {
            return Err(SINGULAR);
        }
        let equation = std::mem::take(&mut rows[pivot].0);
        // Only columns in the pivot row can change degree during this step.
        // Remove them once and reinsert once, even for a high-degree net.
        for &j in equation.keys() {
            if j == col || j == n {
                continue;
            }
            degrees.remove(&(columns[j].len(), j));
            columns[j].remove(&pivot);
        }
        for i in pending {
            if i == pivot {
                continue;
            }
            debit(budget, 8 * equation.len())?;
            let row = &mut rows[i].0;
            let scale = row.remove(&col).ok_or(SINGULAR)? / divisor;
            count -= 1;
            for (&j, &v) in &equation {
                if j == col {
                    continue;
                }
                let previous = row.get(&j).copied();
                let next = previous.unwrap_or(0.) - scale * v;
                if !next.is_finite() {
                    return Err(SINGULAR);
                }
                if next == 0. {
                    if previous.is_some() {
                        row.remove(&j);
                        count -= 1;
                        if j < n {
                            columns[j].remove(&i);
                        }
                    }
                } else {
                    if previous.is_none() {
                        count += 1;
                        if count > MAX_NONZERO {
                            return Err(LIMIT);
                        }
                        if j < n {
                            columns[j].insert(i);
                        }
                    }
                    row.insert(j, next);
                }
            }
        }
        for &j in equation.keys() {
            if j != col && j != n {
                degrees.insert((columns[j].len(), j));
            }
        }
        order.push((col, divisor, equation));
    }
    let mut x = vec![0.; n + 1];
    for (col, d, eq) in order.into_iter().rev() {
        let mut b = *eq.get(&n).unwrap_or(&0.);
        for (k, v) in eq {
            if k != col && k != n {
                b -= v * x[k];
            }
        }
        x[col] = b / d;
        if !x[col].is_finite() {
            return Err(SINGULAR);
        }
    }
    for row in original {
        let (mut residual, mut norm) = (0., 0.);
        for (j, v) in row {
            let term = if j == n { -v } else { v * x[j] };
            residual += term;
            norm += term.abs();
        }
        if !norm.is_finite() || !residual.is_finite() || residual.abs() > 1e-10 + 1e-8 * norm {
            return Err(SINGULAR);
        }
    }
    Ok(x)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sparse_and_dense_agree_on_nonsymmetric_systems() {
        for n in [2, 3, 13, 63, 97, 192] {
            let mut a = vec![vec![0.; n + 1]; n];
            let mut b = vec![Row::default(); n];
            for i in 0..n {
                a[i][i] = 4.;
                a[i][(i + 1) % n] -= 0.7;
                a[i][(i * 17 + 5) % n] += 1.;
                a[i][n] = (i as f64 - 4.2).sin();
                for j in 0..=n {
                    if a[i][j] != 0. {
                        b[i][j] = a[i][j];
                    }
                }
            }
            a.swap(0, n - 1);
            b.swap(0, n - 1);
            let dense = super::super::eliminate(a).unwrap();
            let sparse = solve(b, &mut 80_000_000).unwrap();
            for i in 0..=n {
                assert!((dense[i] - sparse[i]).abs() < 1e-10);
            }
        }
    }
    #[test]
    fn sparse_rejects_singular_nonfinite_and_exhausted_systems() {
        let mut a = vec![Row::default(); 2];
        for row in &mut a {
            row[0] = 1.;
            row[1] = 1.;
        }
        assert_eq!(solve(a.clone(), &mut 0).unwrap_err(), LIMIT);
        assert_eq!(solve(a.clone(), &mut 1000).unwrap_err(), SINGULAR);
        a[0][1] = f64::NAN;
        assert_eq!(solve(a, &mut 1000).unwrap_err(), SINGULAR);
    }
    #[test]
    fn voltage_ladder_2048_stages() {
        let n = 2048;
        let mut input = vec![(n + 1) as f64, (n + 1) as f64, 1., 2., 12.];
        for _ in 0..n {
            input.extend([2., 2., 1e3]);
        }
        input.extend([0., 2.]);
        for i in 1..n {
            input.extend([(2 * i + 1) as f64, (2 * i + 2) as f64]);
        }
        input.extend([(2 * n + 1) as f64, 1.]);
        let data = crate::compute(1, &input).unwrap();
        assert_eq!(data[0], 1.);
        let offset = 2 + 2 * (n + 1) + data[1] as usize;
        let expected = 12. / (1000. * n as f64);
        for i in 1..=n {
            assert!((data[offset + 2 * i + 1] - expected).abs() < 1e-12);
        }
        assert!((data[offset + 1] + expected).abs() < 1e-12);
    }
}
