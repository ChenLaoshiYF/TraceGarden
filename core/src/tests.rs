use super::{dc, router, Input};

struct Analysis {
    solved: bool,
    nets: Vec<f64>,
    volts: Vec<f64>,
    readings: Vec<[f64; 2]>,
    codes: Vec<u32>,
}

fn analyze(parts: &[(usize, usize, f64)], wires: &[(usize, usize)]) -> Analysis {
    let mut input = vec![parts.len() as f64, wires.len() as f64];
    let mut pins = 0;
    for &(k, n, v) in parts {
        input.extend([k as f64, n as f64, v]);
        pins += n;
    }
    for &(a, b) in wires {
        input.extend([a as f64, b as f64]);
    }
    let out = dc::analyze(&mut Input(input.iter())).unwrap();
    let end = 2 + pins + out[1] as usize;
    let last = end + 2 * parts.len();
    Analysis {
        solved: out[0] == 1.,
        nets: out[2..2 + pins].to_vec(),
        volts: out[2 + pins..end].to_vec(),
        readings: out[end..last]
            .chunks_exact(2)
            .map(|p| [p[0], p[1]])
            .collect(),
        codes: out[last..].chunks_exact(3).map(|p| p[0] as u32).collect(),
    }
}

fn near(a: f64, b: f64) {
    assert!((a - b).abs() < 1e-8, "left {a}, right {b}");
}

#[test]
fn series_led_and_power_balance() {
    let circuit = analyze(
        &[(1, 2, 5.), (2, 2, 330.), (3, 2, 2.)],
        &[(0, 2), (3, 4), (5, 1)],
    );
    assert!(circuit.solved);
    assert!(circuit.codes.is_empty());
    assert_eq!(circuit.nets, vec![0., 1., 0., 2., 2., 1.]);
    near(circuit.volts[0], 5.);
    near(circuit.volts[1], 0.);
    near(circuit.readings[1][1], 3. / 331.);
    near(circuit.readings[2][1], 3. / 331.);
    near(circuit.readings.iter().map(|[v, i]| v * i).sum(), 0.);
}

#[test]
fn ground_symbols_are_common_and_define_reference() {
    let circuit = analyze(
        &[
            (1, 2, 9.),
            (2, 2, 1000.),
            (2, 2, 2000.),
            (8, 1, 0.),
            (8, 1, 0.),
        ],
        &[(0, 2), (1, 5), (3, 6), (4, 7)],
    );
    assert_eq!(circuit.nets[3], circuit.nets[4]);
    near(circuit.volts[0], 3.);
    near(circuit.volts[1], -6.);
    near(circuit.readings[0][1], -0.003);
}

#[test]
fn series_voltage_sources() {
    let r = analyze(
        &[(1, 2, 2.), (1, 2, 3.), (2, 2, 1000.)],
        &[(0, 4), (1, 2), (3, 5)],
    );
    assert!(r.solved);
    near(r.readings[2][1], 0.005);
}

#[test]
fn reverse_diode_and_open_capacitor() {
    let r = analyze(
        &[(1, 2, 5.), (4, 2, 0.7), (6, 2, 0.000001)],
        &[(0, 3), (1, 2), (0, 4), (1, 5)],
    );
    near(r.readings[1][1], 0.);
    near(r.readings[1][0], -5.);
    near(r.readings[2][0], 5.);
    near(r.readings[2][1], 0.);
}

#[test]
fn switch_and_inductor() {
    for state in [0., 1.] {
        let r = analyze(
            &[(1, 2, 5.), (5, 2, state), (2, 2, 1000.), (7, 2, 0.1)],
            &[(0, 2), (3, 4), (5, 6), (7, 1)],
        );
        near(r.readings[0][1], -state * 5. / 1000.002);
    }
}

#[test]
fn no_fake_voltage_across_floating_islands() {
    let r = analyze(&[(1, 2, 5.), (1, 2, 3.), (6, 2, 0.1)], &[(0, 4), (2, 5)]);
    assert!(r.solved && r.codes.contains(&10));
    assert!(r.readings[2][0].is_nan());
}

#[test]
fn short_and_parallel_sources_reported() {
    for wires in [vec![(0, 1)], vec![(0, 2), (3, 1)]] {
        let r = analyze(&[(1, 2, 5.), (5, 2, 1.)], &wires);
        assert!(!r.solved && r.codes.contains(&8));
        assert!(r.readings[0][1].is_nan());
    }
    let r = analyze(&[(1, 2, 5.), (1, 2, 3.)], &[(0, 2), (1, 3)]);
    assert!(!r.solved && r.codes.contains(&12));
}

#[test]
fn invalid_and_unknown_inputs_never_forge_measurements() {
    let r = analyze(
        &[(0, 3, 0.), (2, 2, -1.), (2, 1, 1.)],
        &[(0, 6), (0, 0), (0, 1), (1, 0)],
    );
    assert!(!r.solved);
    for code in [1, 2, 3, 4, 5, 6, 7, 9] {
        assert!(r.codes.contains(&code));
    }
    assert!(r.readings.iter().all(|r| r[1].is_nan()));
    assert!(dc::analyze(&mut Input([1., 1., 1.].iter())).is_none());
    assert!(dc::analyze(&mut Input([4097., 0.].iter())).is_none());
}

#[test]
fn direct_led_triggers_threshold_warning() {
    let r = analyze(
        &[(1, 2, 5.), (3, 2, 2.), (2, 2, 10.)],
        &[(0, 2), (1, 3), (0, 4), (1, 5)],
    );
    assert!(r.codes.contains(&14) && r.codes.contains(&15));
}

fn route(pads: &[(f64, f64)], wires: &[(usize, usize, usize)]) -> Vec<f64> {
    let mut input = vec![0., 0., 100., 100., pads.len() as f64, wires.len() as f64];
    for &(x, y) in pads {
        input.extend([x, y]);
    }
    for &(a, b, layer) in wires {
        input.extend([a as f64, b as f64, layer as f64]);
    }
    router::route(&mut Input(input.iter())).unwrap()
}

#[test]
fn crossing_paths_use_distinct_layers() {
    let r = route(
        &[(10., 50.), (90., 50.), (50., 10.), (50., 90.)],
        &[(0, 1, 0), (2, 3, 0)],
    );
    assert_eq!(r, [2., 0., 0., 1., 0.]);
}

#[test]
fn bends_avoid_an_unconnected_pad() {
    let r = route(&[(10., 50.), (90., 50.), (50., 50.)], &[(0, 1, 1)]);
    assert_eq!(&r[..3], &[1., 1., 2.]);
    assert!((r[4] - 50.).abs() >= 5.);
}

#[test]
fn off_grid_endpoints_are_not_snapped() {
    let r = route(&[(10.25, 40.75), (70., 80.)], &[(0, 1, 0)]);
    assert_eq!(r[2], 1.);
    assert!((r[3] == 10.25 && r[4] == 80.) || (r[3] == 70. && r[4] == 40.75));
}

#[test]
fn no_partial_route_for_invalid_locations() {
    for pads in [
        [(1., 5.), (80., 50.), (20., 20.)],
        [(10., 5.), (80., 50.), (15., 5.)],
    ] {
        assert_eq!(route(&pads, &[(0, 1, 0)]), [1., -1., 0.]);
    }
    assert!(router::route(&mut Input([0., 0., f64::NAN, 5., 0., 0.].iter())).is_none());
}
#[test]
fn npn_active_saturated_and_pnp_mirror() {
    for (k, sign) in [(9, 1.), (10, -1.)] {
        for rb in [100_000., 1000.] {
            let r = analyze(
                &[(1, 2, 5. * sign), (2, 2, rb), (2, 2, 100.), (k, 3, 100.)],
                &[(0, 2), (0, 4), (1, 6), (3, 7), (5, 8)],
            );
            assert!(r.solved);
            let ideal = (5. - 0.65) / (rb + 100.) * 100.;
            let ic = ideal.min((5. - 0.15) / 102.);
            near(r.readings[3][1], sign * ic);
            near(r.readings[3][0], sign * (5. - ic * 100.));
        }
    }
}
#[test]
fn voltmeter_and_shunt_use_different_sockets() {
    for (kind, load, pin) in [(12, 1e7, 5), (13, 0.01, 6)] {
        let r = analyze(
            &[(1, 2, 3.), (2, 2, 220.), (kind, 3, load)],
            &[(0, 2), (3, pin), (1, 4)],
        );
        assert!(r.solved);
        near(r.readings[2][1], 3. / (220. + load));
    }
}
#[test]
fn dependent_voltage_and_current_source() {
    let r = analyze(
        &[(1, 2, 1.5), (15, 4, 2.), (2, 2, 1000.)],
        &[(1, 3), (0, 4), (1, 5), (2, 6), (1, 7)],
    );
    assert!(r.solved);
    near(r.readings[2][0], 3.);
    let r = analyze(&[(14, 2, 0.002), (2, 2, 1500.)], &[(0, 3), (1, 2)]);
    assert!(r.solved);
    near(r.readings[1][0], 3.);
}
#[test]
fn potentiometer_wiper() {
    let data = [2., 2., 1., 2., 4., 11., 3., 10000., 0.25, 1., 2., 0., 4.];
    let out = dc::analyze(&mut Input(data.iter())).unwrap();
    near(out[7 + out[5] as usize], 1.);
}

#[test]
fn ohmmeter_uses_one_volt_only_when_unpowered() {
    let r = analyze(
        &[(16, 3, 1.), (2, 2, 220.), (2, 2, 220.)],
        &[(0, 3), (4, 5), (6, 1)],
    );
    assert!(r.solved);
    near(r.readings[0][1], -1. / 440.);
    let r = analyze(&[(16, 3, 1.), (1, 2, 5.)], &[(0, 4), (1, 3)]);
    assert!(!r.solved);
}

#[test]
fn resistance_probe_is_local_to_its_island() {
    let parts = [(16, 3, 1.), (2, 2, 220.), (1, 2, 5.), (2, 2, 500.)];
    let mut wires = vec![(0, 3), (1, 4), (5, 7), (6, 8)];
    let r = analyze(&parts, &wires);
    assert!(r.solved);
    near(r.readings[0][1], -1. / 220.);
    near(r.readings[2][1], -5. / 500.);
    wires.push((3, 6));
    let invalid = analyze(&parts, &wires);
    assert!(!invalid.solved);
    assert!(invalid.readings[0][1].is_nan());
}

#[test]
fn tee_preserves_branch_currents() {
    let r = analyze(
        &[(1, 2, 5.), (17, 1, 0.), (2, 2, 1000.), (2, 2, 2000.)],
        &[(0, 2), (2, 3), (2, 5), (1, 4), (1, 6)],
    );
    assert!(r.solved);
    near(r.readings[0][1], -0.0075);
}

#[test]
fn preserve_copper_and_route_across_on_reverse_layer() {
    let mut data = vec![
        0., 0., 100., 100., 4., 2., 10., 50., 90., 50., 50., 10., 50., 90., 0., 1., 0., 2., 3., 0.,
        1., 0., 2., 32., 38., 68., 62.,
    ];
    let r = router::route(&mut Input(data.iter())).unwrap();
    assert_eq!(&r[..7], &[2., 0., 2., 32., 38., 68., 62.]);
    assert_eq!(r[7], 1.);
    data.pop();
    assert!(router::route(&mut Input(data.iter())).is_none());
}

#[test]
fn scope_does_not_load_or_join_probes() {
    let a = analyze(
        &[(1, 2, 6.), (2, 2, 1000.), (2, 2, 2000.), (18, 3, 0.)],
        &[(0, 2), (3, 4), (1, 5), (6, 1), (7, 0), (8, 3)],
    );
    assert!(a.solved && !a.codes.contains(&1));
    assert_ne!(a.nets[6], a.nets[7]);
    assert_ne!(a.nets[7], a.nets[8]);
    assert!((a.readings[2][0] - 4.).abs() < 1e-8);
}

#[test]
fn profile_routes_around_a_narrow_slot_on_either_layer() {
    for layer in [0., 1.] {
        let mut v = vec![
            0., 0., 120., 100., 2., 1., 20., 50., 100., 50., 0., 1., layer, 0., -36., 2., 4., 0.,
            0., 120., 0., 120., 100., 0., 100., 4., 61., 30., 62., 30., 62., 70., 61., 70.,
        ];
        let result = router::route(&mut Input(v.iter())).unwrap();
        assert_eq!(result[1], layer);
        assert!(result[2] >= 2.);
        assert!(result[3..].chunks(2).any(|p| p[1] < 25. || p[1] > 75.));
        v[6] = 61.5;
        assert_eq!(router::route(&mut Input(v.iter())).unwrap()[1], -1.);
        v.pop();
        assert!(router::route(&mut Input(v.iter())).is_none());
    }
}

#[test]
fn profile_cannot_route_outside_a_concave_board() {
    let mut v = vec![
        0., 0., 120., 100., 2., 1., 20., 80., 100., 80., 0., 1., 0., 0., -36., 1., 8., 0., 0.,
        120., 0., 120., 100., 70., 100., 70., 40., 50., 40., 50., 100., 0., 100.,
    ];
    let result = router::route(&mut Input(v.iter())).unwrap();
    assert!(result[2] >= 2.);
    assert!(result[3..].chunks(2).any(|p| p[1] < 35.));
    v[6] = 60.;
    assert_eq!(router::route(&mut Input(v.iter())).unwrap()[1], -1.);
}

#[test]
fn independent_numeric_sessions_are_thread_safe() {
    let packet = [2.0, 3.0, 1.0, 9.0, 1.0, 2.0, 8.0];
    let answer = super::compute(8, &packet).unwrap();
    assert_eq!(answer.len(), 3);
    assert!((answer[1] - 2.).abs() < 1e-10 && (answer[2] - 3.).abs() < 1e-10);
    std::thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| {
                for _ in 0..32 {
                    assert_eq!(super::compute(8, &packet).unwrap(), answer);
                    assert!(super::compute(8, &packet[..3]).is_none());
                }
            });
        }
    });
    assert!(super::compute(0, &[]).is_none());
    assert!(super::compute(8, &vec![0.; 360_002]).is_none());
}
