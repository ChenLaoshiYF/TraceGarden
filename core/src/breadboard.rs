//! Through-hole contacts. Node identity belongs to the spring strip; a wire plug
//! and a part lead are distinct objects even when the strip joins them.
//! The adapter uses 1-based addresses. Zero means an external terminal.
use crate::Input;

use crate::fritzing::MAX_HOLES;
const MAX_LEADS: usize = 16_000;
const MAX_ENDS: usize = 10_000;
const EMPTY: usize = 0;
const LEAD: usize = 1;
const COVER: usize = 2;
const PLUG: usize = 3;
const ABSENT: f64 = -1.;
const WRONG_STRIP: f64 = -2.;
const TAKEN: f64 = -3.;
const COVERED: f64 = -4.;
const FULL: f64 = -5.;

fn coord(input: &mut Input<'_>) -> Option<f64> {
    let n = input.number()?;
    (n.abs() <= 10_000_000.).then_some(n)
}

/// Each input item is (socket, strip, is_virtual_terminal).
/// Return the first contact on that strip, plus any earlier physical occupant.
/// A virtual terminal is the electrical end of a jumper. It does not occupy a
/// second hole: physical occupancy is accounted for by the plug allocator.
pub fn contacts(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(MAX_HOLES)?;
    let leads = input.index(MAX_LEADS)?;
    let mut occupied = vec![0_usize; n + 1];
    let mut leader = vec![0_usize; n + 1];
    let mut out = Vec::with_capacity(1 + 2 * leads);
    out.push(leads as f64);
    for i in 1..=leads {
        let hole = input.index(n)?;
        let group = input.index(n)?;
        let terminal = input.index(1)? != 0;
        if hole == 0 || group == 0 {
            return None;
        }
        if leader[group] == 0 {
            leader[group] = i;
        }
        let previous = if terminal { 0 } else { occupied[hole] };
        if !terminal && previous == 0 {
            occupied[hole] = i;
        }
        out.extend([leader[group] as f64, previous as f64]);
    }
    (input.0.len() == 0).then_some(out)
}

#[derive(Default, Clone, Copy)]
struct Hole {
    x: f64,
    y: f64,
    strip: usize,
    status: usize,
}

#[derive(Clone, Copy)]
struct End {
    owner: usize,
    fixed: usize,
    tx: f64,
    ty: f64,
    other: usize,
}

fn reserve(holes: &mut [Hole], desired: usize, owner: usize, preserve: bool) -> f64 {
    if desired == 0 || desired >= holes.len() {
        return ABSENT;
    }
    let same = owner != 0 && holes[owner].strip == holes[desired].strip;
    if !preserve && !same {
        return WRONG_STRIP;
    }
    match holes[desired].status {
        LEAD | PLUG => TAKEN,
        COVER => COVERED,
        _ => {
            holes[desired].status = PLUG;
            if !preserve {
                desired as f64
            } else if same {
                1.
            } else {
                2.
            }
        }
    }
}

/// Place all manually selected sockets before filling implicit legacy plugs.
/// The strip index is a compact adjacency list, not a full scan per endpoint.
pub fn allocate(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(MAX_HOLES)?;
    let count = input.index(MAX_ENDS)?;
    let mut holes = vec![Hole::default(); n + 1];
    let mut head = vec![0; n + 1];
    let mut next = vec![0; n + 1];
    for h in &mut holes[1..] {
        *h = Hole {
            x: coord(input)?,
            y: coord(input)?,
            strip: input.index(n)?,
            status: input.index(COVER)?,
        };
        if h.strip == 0 {
            return None;
        }
    }
    // Retain the atlas order for deterministic ties on either side of a lead.
    for i in (1..=n).rev() {
        let s = holes[i].strip;
        next[i] = head[s];
        head[s] = i;
    }
    let mut ends = Vec::with_capacity(count);
    let mut out = vec![0.; count + 1];
    out[0] = count as f64;
    for item in &mut out[1..] {
        let e = End {
            owner: input.index(n)?,
            fixed: input.index(n + 1)?,
            tx: coord(input)?,
            ty: coord(input)?,
            other: input.index(count)?,
        };
        if e.fixed != 0 {
            *item = reserve(&mut holes, e.fixed, e.owner, false);
        }
        ends.push(e);
    }
    if input.0.len() != 0 {
        return None;
    }
    let mut budget = 2_000_000_usize;
    for (i, e) in ends.iter().enumerate() {
        if e.fixed != 0 || e.owner == 0 {
            continue;
        }
        let lead = holes[e.owner];
        let target = if e.other > 0 && out[e.other] > 0. {
            holes[out[e.other] as usize]
        } else if e.other > 0 && out[e.other] < 0. {
            lead
        } else {
            Hole {
                x: e.tx,
                y: e.ty,
                ..Hole::default()
            }
        };
        let mut best = 0;
        let mut score = f64::INFINITY;
        let mut k = head[lead.strip];
        while k != 0 {
            budget = budget.checked_sub(1)?;
            let h = holes[k];
            if h.status == EMPTY {
                let dist = |p: Hole| ((h.x - p.x) * (h.x - p.x) + (h.y - p.y) * (h.y - p.y)).sqrt();
                let cost = dist(lead) + 0.65 * dist(target);
                if cost < score {
                    score = cost;
                    best = k;
                }
            }
            k = next[k];
        }
        out[i + 1] = if best == 0 {
            FULL
        } else {
            holes[best].status = PLUG;
            best as f64
        };
    }
    Some(out)
}

/// Resolve an edit without ever moving an old plug. Per plug the result is
/// 1 (old contact remains on that strip), 2 (an independent terminal is needed)
/// or a conflict code. The caller only commits after all plugs are resolved.
pub fn preserve(input: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = input.index(MAX_HOLES)?;
    let count = input.index(MAX_ENDS)?;
    let mut holes = vec![Hole::default(); n + 1];
    for h in &mut holes[1..] {
        h.strip = input.index(n)?;
        h.status = input.index(COVER)?;
        if h.strip == 0 {
            return None;
        }
    }
    let mut out = Vec::with_capacity(count + 1);
    out.push(count as f64);
    for _ in 0..count {
        let desired = input.index(n + 1)?;
        let owner = input.index(n)?;
        out.push(reserve(&mut holes, desired, owner, true));
    }
    (input.0.len() == 0).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn call(f: fn(&mut Input<'_>) -> Option<Vec<f64>>, data: &[f64]) -> Option<Vec<f64>> {
        f(&mut Input(data.iter()))
    }
    #[test]
    fn terminal_joins_strip_without_double_occupation() {
        let rows = [
            4., 5., 1., 1., 1., 1., 1., 0., 2., 1., 0., 1., 1., 0., 4., 3., 0.,
        ];
        assert_eq!(
            call(contacts, &rows).unwrap(),
            [5., 1., 0., 1., 0., 1., 0., 1., 2., 5., 0.]
        );
    }
    #[test]
    fn plug_survives_unplug_reseat_and_same_row_on_another_board() {
        let mut a = vec![4., 1., 1., 0., 1., 1., 2., 0., 3., 0., 1., 2.];
        for (pin, expected) in [(2., 1.), (3., 2.), (4., 2.), (0., 2.)] {
            a[11] = pin;
            assert_eq!(call(preserve, &a).unwrap(), [1., expected]);
        }
        a[3] = 1.;
        assert_eq!(call(preserve, &a).unwrap()[1], TAKEN);
        a[3] = 2.;
        assert_eq!(call(preserve, &a).unwrap()[1], COVERED);
        a[10] = 5.;
        assert_eq!(call(preserve, &a).unwrap()[1], ABSENT);
    }
    #[test]
    fn earlier_plug_wins_and_no_relocation() {
        let a = [2., 2., 1., 0., 1., 1., 1., 2., 1., 2.];
        assert_eq!(call(preserve, &a).unwrap(), [2., 1., TAKEN]);
    }
    #[test]
    fn fixed_first_then_available_then_full() {
        let mut a = vec![
            5., 4., 0., 0., 1., 1., 0., 16., 1., 0., 0., 32., 1., 0., 0., 48., 1., 2., 0., 64., 2.,
            0.,
        ];
        a.extend([
            1., 0., 0., 16., 0., 1., 2., 0., 32., 0., 1., 0., 0., 32., 0., 1., 5., 0., 0., 0.,
        ]);
        assert_eq!(call(allocate, &a).unwrap(), [4., 3., 2., FULL, WRONG_STRIP]);
        a[22] = 0.5;
        assert!(call(allocate, &a).is_none());
    }
    #[test]
    fn invalid_input_cannot_claim_a_hole() {
        for f in [contacts, allocate, preserve] {
            for raw in [
                &[1.][..],
                &[0., 0., 1.],
                &[f64::NAN, 0.],
                &[-1., 0.],
                &[MAX_HOLES as f64 + 1., 0.],
            ] {
                assert!(call(f, raw).is_none());
            }
        }
        assert!(call(contacts, &[10080., 1., 10080., 10080., 0.]).is_some());
        assert!(call(contacts, &[1., 1., 0., 1., 0.]).is_none());
        assert!(call(preserve, &[1., 1., 1., 0., 1., 2.]).is_none());
    }
}
