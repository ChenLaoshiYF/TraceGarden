//! DC operating point by modified nodal analysis (MNA).
//! One reference per conductive island. Open branches never fix a floating voltage.
use crate::{union::Union, Input};

const BATTERY: usize = 1;
const RESISTOR: usize = 2;
const LED: usize = 3;
const DIODE: usize = 4;
const SWITCH: usize = 5;
const CAPACITOR: usize = 6;
const INDUCTOR: usize = 7;
const GROUND: usize = 8;
const UNKNOWN: usize = 0;
const MAX_PINS: usize = 32768;
const MAX_UNKNOWNS: usize = 192;
const R_CLOSED: f64 = 0.001;
const R_FORWARD: f64 = 1.;
const G_REVERSE: f64 = 1e-11;

struct Part {
    kind: usize,
    value: f64,
    first: usize,
    count: usize,
}

#[derive(Clone, Copy)]
struct Branch {
    part: usize,
    kind: usize,
    value: f64,
    a: usize,
    b: usize,
}

impl Branch {
    fn open(&self) -> bool {
        self.kind == CAPACITOR || (self.kind == SWITCH && self.value == 0.)
    }
    fn nonlinear(&self) -> bool {
        matches!(self.kind, DIODE | LED)
    }
    /// i = g * (v - offset) in the active region.
    fn linearize(&self, on: bool) -> (f64, f64) {
        match self.kind {
            RESISTOR => (1. / self.value.max(R_CLOSED), 0.),
            SWITCH | INDUCTOR => (1. / R_CLOSED, 0.),
            LED | DIODE if on => (1. / R_FORWARD, self.value),
            LED | DIODE => (G_REVERSE, 0.),
            _ => (0., 0.),
        }
    }
}

#[derive(Default)]
struct Island {
    nodes: Vec<usize>,
    branches: Vec<Branch>,
    sources: usize,
    short: bool,
}

/// Input: part count, wire count, (kind, pin count, value)*, (a, b)*.
/// Output: solved, net count, pin-to-net*, net voltage*, (V,I)*, (code,index,detail)*.
/// NaN means no DC measurement is available.
pub(crate) fn analyze(input: &mut Input) -> Option<Vec<f64>> {
    let part_count = input.index(4096)?;
    let wires = input.index(16384)?;
    let mut parts = Vec::with_capacity(part_count);
    let mut total = 0;
    for _ in 0..part_count {
        let kind = input.index(GROUND)?;
        let count = input.index(MAX_PINS - total)?;
        let value = input.number()?;
        parts.push(Part {
            kind,
            value,
            first: total,
            count,
        });
        total += count;
    }

    let mut issues = Vec::new();
    let mut issue = |code: u32, idx: usize, detail: f64| {
        issues.extend([code as f64, idx as f64, detail]);
    };
    let mut links = Union::new(total);
    let mut degree = vec![0u32; total];
    let mut ground_pin = None;
    for p in &parts {
        if p.kind == GROUND && p.count == 1 {
            if let Some(g) = ground_pin {
                links.join(g, p.first);
            }
            ground_pin = Some(p.first);
        }
    }
    let mut seen = std::collections::BTreeSet::new();
    let mut ok = true;
    for i in 0..wires {
        let a = input.index(total)?;
        let b = input.index(total)?;
        if a == total || b == total {
            issue(4, i, 0.);
            ok = false;
        } else if a == b {
            issue(5, i, 0.);
        } else if !seen.insert((a.min(b), a.max(b))) {
            issue(6, i, 0.);
        } else {
            links.join(a, b);
            degree[a] += 1;
            degree[b] += 1;
        }
    }
    let (net, count) = links.labels();
    let ground = ground_pin.map(|p| net[p]);
    let mut conducting = Union::new(count);
    let mut shorts = Union::new(count);
    let mut branches = Vec::new();

    for (i, p) in parts.iter().enumerate() {
        if p.kind == UNKNOWN {
            issue(1, i, 0.);
            continue;
        }
        let required = if p.kind == GROUND { 1 } else { 2 };
        if p.count != required {
            issue(2, i, required as f64);
            ok = false;
            continue;
        }
        let loose = degree[p.first..p.first + p.count]
            .iter()
            .filter(|&&d| d == 0)
            .count();
        if loose != 0 {
            issue(7, i, loose as f64);
        }
        if p.kind == GROUND {
            continue;
        }
        let valid = p.value.is_finite()
            && match p.kind {
                BATTERY => p.value.abs() <= 1e6,
                RESISTOR => (0.0..=1e12).contains(&p.value),
                SWITCH => p.value == 0. || p.value == 1.,
                LED | DIODE => (0.0..=100.).contains(&p.value),
                _ => p.value >= 0.,
            };
        if !valid {
            issue(3, i, 0.);
            ok = false;
            continue;
        }
        let a = net[p.first];
        let b = net[p.first + 1];
        let branch = Branch {
            part: i,
            kind: p.kind,
            value: p.value,
            a,
            b,
        };
        if !branch.open() {
            conducting.join(a, b);
            if matches!(p.kind, SWITCH | INDUCTOR) || (p.kind == RESISTOR && p.value == 0.) {
                shorts.join(a, b);
            }
        }
        branches.push(branch);
    }

    let (island_id, num_islands) = conducting.labels();
    let mut islands: Vec<Island> = (0..num_islands).map(|_| Island::default()).collect();
    for (node, &i) in island_id.iter().enumerate() {
        islands[i].nodes.push(node);
    }
    for &b in &branches {
        if b.open() {
            continue;
        }
        let island = &mut islands[island_id[b.a]];
        if b.kind == BATTERY {
            island.sources += 1;
            if shorts.root(b.a) == shorts.root(b.b) && b.value != 0. {
                issue(8, b.part, 0.);
                island.short = true;
                ok = false;
            }
        }
        island.branches.push(b);
    }
    let powered = islands.iter().filter(|i| i.sources > 0).count();
    if powered == 0 {
        issue(9, 0, 0.);
        ok = false;
    }
    if powered > 1 {
        issue(10, 0, powered as f64);
    }
    let mut volts = vec![f64::NAN; count];
    let mut readings = vec![[f64::NAN; 2]; parts.len()];
    let mut local = vec![0; count];
    if let Some(g) = ground {
        volts[g] = 0.;
    }
    // Upper bound on the total work of nonlinear and disconnected systems.
    let mut budget = 80_000_000usize;
    for island in islands {
        if island.sources == 0 || island.short {
            continue;
        }
        let source = island.branches.iter().find(|b| b.kind == BATTERY)?;
        let reference = ground
            .filter(|g| island.nodes.contains(g))
            .unwrap_or(source.b);
        let nv = island.nodes.len() - 1;
        let n = nv + island.sources;
        if n > MAX_UNKNOWNS {
            issue(11, source.part, n as f64);
            ok = false;
            continue;
        }
        // The reference is mapped to n. It is elided from the system.
        local[reference] = n;
        for (k, &node) in island.nodes.iter().filter(|&&v| v != reference).enumerate() {
            local[node] = k;
        }
        match solve(&island.branches, &local, nv, n, &mut budget) {
            Ok(solution) => {
                for &node in &island.nodes {
                    volts[node] = solution[local[node]];
                }
                let mut j = nv;
                for b in &island.branches {
                    let v = volts[b.a] - volts[b.b];
                    let current = if b.kind == BATTERY {
                        j += 1;
                        solution[j - 1]
                    } else {
                        let (g, offset) = b.linearize(v > b.value);
                        g * (v - offset)
                    };
                    readings[b.part] = [v, current];
                    if b.kind == LED && current > 0.020 {
                        issue(14, b.part, current);
                    }
                    if b.kind == RESISTOR && v * current > 0.25 {
                        issue(15, b.part, v * current);
                    }
                }
            }
            Err(code) => {
                issue(code, source.part, n as f64);
                ok = false;
            }
        }
    }
    for b in branches.iter().filter(|b| b.open()) {
        if island_id[b.a] == island_id[b.b] && volts[b.a].is_finite() && volts[b.b].is_finite() {
            readings[b.part] = [volts[b.a] - volts[b.b], 0.];
        }
    }
    let mut output = vec![if ok { 1. } else { 0. }, count as f64];
    output.extend(net.into_iter().map(|n| n as f64));
    output.extend(volts);
    output.extend(readings.into_iter().flatten());
    output.extend(issues);
    Some(output)
}

fn solve(
    branches: &[Branch],
    local: &[usize],
    nv: usize,
    n: usize,
    budget: &mut usize,
) -> Result<Vec<f64>, u32> {
    let mut enabled = vec![false; branches.len()];
    for _ in 0..32 {
        *budget = budget.checked_sub(n * n * n).ok_or(16u32)?;
        let mut matrix = vec![vec![0.; n + 1]; n];
        let mut src = nv;
        for (i, branch) in branches.iter().enumerate() {
            let (a, b) = (local[branch.a], local[branch.b]);
            if branch.kind == BATTERY {
                if a < n {
                    matrix[a][src] += 1.;
                    matrix[src][a] += 1.;
                }
                if b < n {
                    matrix[b][src] -= 1.;
                    matrix[src][b] -= 1.;
                }
                matrix[src][n] = branch.value;
                src += 1;
            } else if a != b {
                let (g, offset) = branch.linearize(enabled[i]);
                if a < n {
                    matrix[a][a] += g;
                    matrix[a][n] += g * offset;
                }
                if b < n {
                    matrix[b][b] += g;
                    matrix[b][n] -= g * offset;
                }
                if a < n && b < n {
                    matrix[a][b] -= g;
                    matrix[b][a] -= g;
                }
            }
        }
        let x = eliminate(matrix).ok_or(12u32)?;
        let mut stable = true;
        for (i, branch) in branches.iter().enumerate() {
            if branch.nonlinear() {
                let dv = x[local[branch.a]] - x[local[branch.b]] - branch.value;
                if dv.abs() > 1e-10 && enabled[i] != (dv > 0.) {
                    enabled[i] = dv > 0.;
                    stable = false;
                }
            }
        }
        if stable {
            return Ok(x);
        }
    }
    Err(13)
}

/// Partial pivoting, with a final reference value of zero.
fn eliminate(mut matrix: Vec<Vec<f64>>) -> Option<Vec<f64>> {
    let n = matrix.len();
    for k in 0..n {
        let mut best = k;
        for i in k + 1..n {
            if matrix[i][k].abs() > matrix[best][k].abs() {
                best = i;
            }
        }
        matrix.swap(k, best);
        let (top, bottom) = matrix.split_at_mut(k + 1);
        let pivot = &top[k];
        if pivot[k].abs() < 1e-15 {
            return None;
        }
        for row in bottom {
            if row[k] == 0. {
                continue;
            }
            let scale = row[k] / pivot[k];
            for j in k + 1..=n {
                row[j] -= scale * pivot[j];
            }
        }
    }
    let mut x = vec![0.; n + 1];
    for i in (0..n).rev() {
        let mut rhs = matrix[i][n];
        for j in i + 1..n {
            rhs -= matrix[i][j] * x[j];
        }
        x[i] = rhs / matrix[i][i];
        if !x[i].is_finite() {
            return None;
        }
    }
    Some(x)
}
