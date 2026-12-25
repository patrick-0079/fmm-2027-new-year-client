use super::*;
use std::f64::consts::FRAC_PI_2;
const T: i64 = 10_000;

fn game(mode: Mode) -> Match {
    let size = match mode {
        Mode::Practice => 1,
        Mode::Duel => 2,
        Mode::Team => 4,
        Mode::Free => FREE_LIMIT as u16,
    };
    let mut g = Match::create(7, mode, (1..=size).collect(), T - 3000);
    for id in g.ids() {
        g.ready(id, T - 3000)
    }
    g
}
fn throw(seq: u16) -> Input {
    Input {
        seq,
        flags: 128,
        yaw: FRAC_PI_2,
        pitch: 0.285,
    }
}
fn snowball(actor: &Fighter) -> Ball {
    Ball {
        number: 1,
        owner: actor.id,
        team: actor.team,
        p: actor.muzzle(),
        v: Position {
            x: RINK.throw_speed,
            y: 0.,
            z: 0.,
        },
        born: T,
    }
}
fn land(g: &mut Match, from: usize, to: usize, at: i64) {
    g.land(snowball(&g.players[from]), Some(to), at)
}

#[test]
fn map_spawns_and_cover() {
    for i in 0..RINK.maps[0].spawns.len() {
        let (mut p, _) = spawn(&RINK.maps[0], i);
        let q = p;
        bound(&RINK.maps[0], &mut p);
        assert_eq!(q.distance2(p), 0.);
        assert!(!solid(&RINK.maps[0], Position { y: 1., ..p }));
    }
    let mut g = game(Mode::Duel);
    g.players[0].p.z = -3.55;
    g.players[1].p = Position {
        x: -2.,
        y: 0.,
        z: -3.55,
    };
    let mut b = snowball(&g.players[0]);
    assert_eq!(b.fly(g.rules.layout(), &g.players, 0.45), Some(None));
    assert!(b.p.x < -6.8);
    let mut p = g.players[0].p;
    p.x = -6.84;
    bound(&RINK.maps[0], &mut p);
    assert!(p.x < -7.1);
}
#[test]
fn movement_countdown_inputs_and_frame_integrity() {
    let mut g = game(Mode::Duel);
    assert_eq!(g.phase(T - 3000), (1, 3000));
    g.update_input(
        1,
        Input {
            flags: 129,
            ..throw(1)
        },
        T - 100,
    );
    g.tick(T - 50);
    g.tick(T);
    assert!(g.players[0].p.x > -8.);
    assert!(g.balls.is_empty());
    g.update_input(1, throw(2), T + 10);
    g.update_input(
        1,
        Input {
            flags: 0,
            yaw: -FRAC_PI_2,
            pitch: 0.,
            ..throw(3)
        },
        T + 20,
    );
    g.tick(T + 50);
    assert_eq!(g.balls.len(), 1);
    assert_eq!(g.players[0].input.yaw, -FRAC_PI_2);
    assert!(g.balls[0].v.x > 0. && g.balls[0].v.y > 0.);
    let pkt = g.frame(T + 50);
    let v = wire::payload(&pkt).unwrap();
    assert_eq!(v.len(), 25 + 26 * 2 + 16);
    assert_eq!(v[0], 0x72);
    assert_eq!(v[21], 1);
    g.update_input(1, throw(2), T + 650);
    for i in 2..=25 {
        g.tick(T + i * 50)
    }
    assert!(g.balls.is_empty());
    assert_eq!(g.players[0].hits, 1);
    assert_eq!(g.players[1].hp, 4);
    assert_eq!(g.players[0].ammo, 2);
}
#[test]
fn cooldown_and_continuous_regeneration() {
    let mut a = Fighter::new(1, 0, Rules::select(Mode::Duel, Some(0), 1, None).unwrap());
    for (n, (delta, permitted, ammo)) in [
        (0, true, 2),
        (599, false, 2),
        (600, true, 1),
        (1200, true, 0),
        (1499, false, 0),
        (1500, false, 1),
        (1800, true, 0),
        (3000, true, 0),
    ]
    .into_iter()
    .enumerate()
    {
        a.input = throw(n as u16 + 1);
        a.supply(T + delta);
        assert_eq!(a.shoot(T + delta, n as u16).is_some(), permitted);
        assert_eq!(a.ammo, ammo)
    }
    a.supply(T + 7500);
    assert_eq!((a.ammo, a.refill), (3, 0))
}
#[test]
fn shield_is_not_extended_and_fifth_hit_ends_once() {
    let mut g = game(Mode::Duel);
    for offset in [0, 600, 1000, 2000, 3000, 4000] {
        land(&mut g, 0, 1, T + offset)
    }
    assert_eq!(
        g.impacts.iter().map(|v| v.kind).collect::<Vec<_>>(),
        vec![2, 1, 2, 2, 2, 3]
    );
    assert_eq!(g.players[0].hits, 5);
    assert_eq!(g.players[1].hp, 0);
    assert_eq!(g.result.as_ref().unwrap().winners, vec![1]);
    assert_eq!(g.elapsed(), 4000);
    g.tick(T + 90000);
    assert!(g.impacts.is_empty());
    assert!(!g.vote(1));
    assert!(g.vote(2));
}
#[test]
fn team_passes_friendly_and_respawns() {
    let mut g = game(Mode::Team);
    g.players[2].p.x = -7.;
    g.players[2].p.z = 0.;
    g.players[1].p.x = -5.;
    let mut b = snowball(&g.players[0]);
    assert_eq!(b.fly(g.rules.layout(), &g.players, 0.3), Some(Some(1)));
    for i in 0..5 {
        land(&mut g, 0, 1, T + i * 1000)
    }
    assert_eq!(g.score, [1, 0]);
    assert!(g.result.is_none());
    g.tick(T + 6999);
    assert_eq!(g.players[1].hp, 0);
    g.tick(T + 7000);
    assert_eq!(g.players[1].hp, 5);
    assert!(g.players[1].p.x > 0.);
    land(&mut g, 0, 1, T + 8000);
    assert_eq!(g.players[1].hp, 5);
    g.score = [9, 8];
    g.players[3].hp = 1;
    land(&mut g, 0, 3, T + 9000);
    assert_eq!(g.result.unwrap().winners, vec![1, 3])
}

#[test]
fn free_for_all_goals_ties_and_abandonment() {
    let mut g = game(Mode::Free);
    assert_eq!(g.players.len(), 8);
    g.players[7].kos = 4;
    g.players[0].hp = 1;
    land(&mut g, 7, 0, T + 1000);
    assert_eq!(g.result.unwrap().winners, vec![8]);
    let mut g = game(Mode::Free);
    g.players[7].kos = 3;
    g.players[5].kos = 3;
    g.tick(T + 90000);
    assert!(g.result.unwrap().winners.is_empty());
    let mut g = game(Mode::Team);
    g.retire(1, T);
    g.retire(3, T + 1);
    assert_eq!(g.result.unwrap().winners, vec![2, 4])
}
#[test]
fn rejoin_pauses_ammo_armor_and_clock_once() {
    let mut g = game(Mode::Duel);
    g.update_input(1, throw(1), T);
    g.tick(T);
    land(&mut g, 1, 0, T + 50);
    g.missing(1, T + 100);
    g.tick(T + 5090);
    assert_eq!(g.phase(T + 5100), (3, 5000));
    g.ready(1, T + 5100);
    assert_eq!(g.phase(T + 5100), (2, 59900));
    assert_eq!((g.players[0].ammo, g.players[0].hp), (2, 4));
    assert_eq!(g.players[0].shield, T + 6050);
    assert_eq!(g.players[0].refill, T + 6500);
    assert_eq!(g.balls[0].born, T + 5000);
    g.missing(1, T + 6200);
    assert_eq!(g.result.unwrap().winners, vec![2]);
}
#[test]
fn offline_timeout_and_midnight_override() {
    let mut g = game(Mode::Duel);
    g.missing(1, T + 500);
    g.ready(1, T + 10500);
    g.tick(T + 10500);
    assert_eq!(g.result.unwrap().winners, vec![2]);
    let mut g = game(Mode::Team);
    g.missing(2, T);
    g.tick(T + 10000);
    assert_eq!(g.phase(T + 10000), (2, 90000));
    assert!(!g.playing(2));
    let remaining = g.phase(T + 10000);
    g.shift(310_000, T + 320_000);
    assert_eq!(g.phase(T + 320_000), remaining);
    assert!(g.result.is_none());
}
#[test]
fn timeout_compares_health_and_practice_is_playable() {
    let mut g = game(Mode::Duel);
    land(&mut g, 1, 0, T);
    g.tick(T + 60000);
    assert_eq!(g.result.unwrap().winners, vec![2]);
    let mut g = game(Mode::Practice);
    assert_eq!(g.ids(), vec![1]);
    for i in 0..=400 {
        g.tick(T + 50 * i)
    }
    assert!(g.players[1].hits > 0);
}
#[test]
fn clients_cannot_report_hits_health_scores_or_outcomes() {
    use serde_json::json;
    for cmd in [
        json!({"op":"hit","key":7,"target":2,"damage":100}),
        json!({"op":"frame","key":7,"red":10,"blue":0}),
        json!({"op":"result","key":7,"winners":[1]}),
        json!({"op":"ready","key":7,"hp":5,"shield":1500}),
        json!({"op":"create","mode":"team","rounds":3,"teamSize":5,"team":1}),
    ] {
        let packet = wire::control(&json!({"type":"snow","cmd":cmd}));
        assert!(wire::parse(wire::payload(&packet).unwrap()).is_none());
    }
    let g = game(Mode::Team);
    let frame = g.frame(T);
    let snapshot = wire::payload(&frame).unwrap();
    assert!(Input::parse(snapshot).is_none());
    assert!(wire::parse(snapshot).is_none());
    let mut input = [0u8; 13];
    input[0] = 0x71;
    input[1] = 7;
    input[5] = 1;
    input[7] = 128;
    assert!(Input::parse(&input[..12]).is_some());
    input[12] = 2;
    assert!(Input::parse(&input).is_none());
}

#[test]
fn two_balls_in_one_tick_resolve_once_and_respect_crouching() {
    let mut g = game(Mode::Team);
    for (number, from) in [(1, 0), (2, 2)] {
        let mut b = snowball(&g.players[from]);
        b.number = number;
        b.p = g.players[1].muzzle();
        b.p.x -= 0.75;
        g.balls.push(b);
    }
    g.tick(T + 50);
    assert_eq!(g.players[1].hp, HP - 1);
    assert_eq!(g.players[0].hits + g.players[2].hits, 1);
    assert_eq!(g.impacts.len(), 2);
    assert_eq!((g.impacts[0].kind, g.impacts[1].kind), (2, 1));
    assert!(g.impacts.iter().all(|impact| impact.target == 2));
    assert!(g.balls.is_empty());

    let mut b = snowball(&g.players[0]);
    b.p = g.players[1].p;
    b.p.y = RINK.standing - 0.05;
    b.p.x -= 0.75;
    g.players[1].crouched = true;
    assert_eq!(b.fly(g.rules.layout(), &g.players, 0.04), None);
    g.players[1].crouched = false;
    assert_eq!(b.fly(g.rules.layout(), &g.players, 0.01), Some(Some(1)));
}

#[test]
fn input_requires_well_formed_bounded_angles_and_sequence() {
    let mut b = [0u8; 12];
    b[0] = 0x71;
    assert!(Input::parse(&b).is_none());
    b[5] = 1;
    assert!(Input::parse(&b).is_some());
    assert!(Input::parse(&b[0..11]).is_none());
    b[11] = 127;
    assert!(Input::parse(&b).is_none());
    b[11] = 0;
    b[9] = 127;
    assert!(Input::parse(&b).is_none());
}

#[test]
fn warmup_and_drop_in_do_not_reset_the_live_game() {
    let mut g = Match::create(4, Mode::Free, vec![1], T);
    g.ready(1, T);
    g.tick(T + 30000);
    assert_eq!(g.phase(T + 30000).0, 5);
    g.update_input(1, throw(1), T + 30100);
    g.tick(T + 30100);
    assert_eq!(g.balls.len(), 1);
    g.add(2, T + 30200);
    g.ready(2, T + 30300);
    assert!(g.balls.is_empty());
    assert_eq!(g.players[0].ammo, 3);
    assert_eq!(g.phase(T + 30300), (1, 3000));
    g.tick(T + 35000);
    land(&mut g, 1, 0, T + 35000);
    g.add(3, T + 36000);
    g.ready(3, T + 36100);
    assert_eq!(g.players[0].hp, 4);
    assert_eq!(g.players[2].shield, T + 37600);
    assert_eq!(g.phase(T + 36100), (2, 87200));
    g.missing(1, T + 37000);
    assert_eq!(g.phase(T + 37000).0, 2);
    g.ready(1, T + 38000);
    assert_eq!(g.players[0].hp, 4);
    g.retire(3, T + 40000);
    g.add(8, T + 40000);
    assert_eq!(g.players.len(), 3);
    for i in 10..15 {
        g.add(i, T + 40000)
    }
    assert_eq!(g.online(), 8);
    assert!(!g.open(Mode::Free, T + 40000));
    g.tick(T + 61000);
    assert_eq!(g.online(), 2);
}
#[test]
fn reconnect_during_solo_warmup_or_loading_cannot_stall_the_rink() {
    let mut g = Match::create(4, Mode::Duel, vec![8], T);
    g.ready(8, T);
    g.missing(8, T + 30000);
    g.ready(8, T + 32000);
    assert_eq!(g.phase(T + 32000).0, 5);
    assert!(g.open(Mode::Duel, T + 32000));
    let mut g = Match::create(5, Mode::Team, vec![1, 2, 3, 4], T);
    g.missing(1, T + 100);
    g.ready(1, T + 300);
    assert!(g.paused.is_none());
    g.tick(T + 21000);
    assert_eq!(g.result.unwrap().reason, "load");
}
#[test]
fn quick_duel_allows_one_player_to_enter_immediately() {
    let mut g = Match::create(4, Mode::Duel, vec![8], T);
    g.ready(8, T);
    assert!(g.open(Mode::Duel, T + 29000));
    assert_eq!(g.phase(T + 29000).0, 5);
    g.add(4, T + 29000);
    g.ready(4, T + 30000);
    assert_eq!(g.phase(T + 31000), (1, 2000));
    assert!(!g.open(Mode::Duel, T + 31000));
}

#[test]
fn every_team_size_needs_both_sides_ready_and_spawns_without_overlaps() {
    for size in 2usize..=5 {
        let n = (size * 2) as u16;
        let mut g = Match::create(7, Mode::Team, (1..=n).collect(), T);
        for id in 1..n {
            g.ready(id, T);
        }
        g.tick(T + 1000);
        assert_eq!(g.phase(T + 1000).0, 0);
        assert!(!g.open(Mode::Team, T + 1000));
        g.ready(n, T + 1000);
        assert_eq!(g.phase(T + 1000), (1, 3000));
        for pair in g.players.chunks_exact(2) {
            let (red, blue) = (&pair[0], &pair[1]);
            assert_eq!((red.team, blue.team), (1, 2));
            assert!(red.p.x < 0. && blue.p.x > 0.);
            assert_eq!((-red.p.x, -red.p.z), (blue.p.x, blue.p.z));
        }
        for (i, p) in g.players.iter().enumerate() {
            assert!(
                g.players[..i]
                    .iter()
                    .all(|other| other.p.distance2(p.p) >= (2. * RINK.radius).powi(2))
            );
        }
        let frame = g.frame(T + 1000);
        let payload = wire::payload(&frame).unwrap();
        assert_eq!(payload[20], n as u8);
        assert_eq!(payload.len(), 25 + n as usize * 26);
        g.tick(T + 4000);
        assert_eq!(g.phase(T + 4000).0, 2);
        g.players[n as usize - 1].hp = 1;
        g.score[0] = 9;
        land(&mut g, 0, n as usize - 1, T + 4050);
        assert_eq!(
            g.result.as_ref().unwrap().winners,
            (1..=n).step_by(2).collect::<Vec<_>>()
        );
        for id in 1..=n {
            assert_eq!(g.vote(id), id == n);
        }
    }
}

#[test]
fn every_map_has_four_times_the_floor_and_connected_clear_spawns() {
    assert!(RINK.maps.len() >= 5);
    for map in &RINK.maps {
        assert!(map.half_width * map.half_depth >= 28. * 22.);
        for &[x, z, w, d, h] in &map.blocks {
            assert!(w > 0. && d > 0. && h > 0.);
            assert!(x.abs() + w * 0.5 < map.half_width && z.abs() + d * 0.5 < map.half_depth);
        }
        // Half-metre grid for a moving, full-sized actor. A valid spawn must
        // be reachable from the middle without crossing a single collider.
        let mut frontier = vec![(0_i32, 0_i32)];
        let mut seen = std::collections::HashSet::new();
        while let Some((x, z)) = frontier.pop() {
            if seen.contains(&(x, z)) {
                continue;
            }
            let p = Position {
                x: x as f64 * 0.5,
                y: 0.,
                z: z as f64 * 0.5,
            };
            let mut q = p;
            bound(map, &mut q);
            if p.distance2(q) > 1e-9 {
                continue;
            }
            seen.insert((x, z));
            frontier.extend([(x - 1, z), (x + 1, z), (x, z - 1), (x, z + 1)]);
        }
        for i in 0..10 {
            let (p, _) = spawn(map, i);
            assert!(
                seen.contains(&((2. * p.x) as i32, (2. * p.z) as i32)),
                "{} disconnected slot {i}",
                map.name
            );
            assert!(!solid(map, Position { y: 1., ..p }));
            for j in 0..i {
                assert!(p.distance2(spawn(map, j).0) > 4.)
            }
        }
    }
}
#[test]
fn rooms_validate_selections_and_do_not_start_an_underfilled_team() {
    assert!(Rules::select(Mode::Free, None, 2, None).is_err());
    assert!(Rules::select(Mode::Team, None, 3, Some(6)).is_err());
    assert!(Rules::select(Mode::Duel, Some(200), 1, None).is_err());
    assert!(Rules::select(Mode::Practice, None, 1, Some(2)).is_err());
    let rules = Rules::select(Mode::Team, Some(3), 7, Some(2)).unwrap();
    let mut g = Match::room(9, 387125, rules, vec![1], T);
    g.ready(1, T);
    for i in 2..=3 {
        g.add(i, T);
        g.ready(i, T);
    }
    g.tick(T + 55_000);
    assert_eq!(g.phase(T + 55_000).0, 5);
    assert!(!g.open(Mode::Free, T + 55_000));
    assert!(g.open(Mode::Team, T + 55_000));
    g.players[0].hp = 1;
    land(&mut g, 1, 0, T + 55_000);
    assert_eq!(g.players[0].hp, 1);
    g.add(4, T + 56_000);
    g.ready(4, T + 56_500);
    assert_eq!(g.phase(T + 56_500), (1, 3000));
    assert!(g.players.iter().all(|p| p.hp == 5));
}
#[test]
fn series_counts_only_wins_resets_inputs_and_ends_at_threshold() {
    for n in [1, 3, 5, 7] {
        let rules = Rules::select(Mode::Duel, Some(4), n, None).unwrap();
        let mut g = Match::room(77, 333333, rules, vec![1, 2], T);
        g.ready(1, T);
        g.ready(2, T);
        if n > 1 {
            let end = g.end;
            g.tick(end);
            assert_eq!(g.phase(end), (6, 4000));
            assert_eq!(g.raw_frame(end)[17], 0x86);
            assert!(g.players.iter().all(|p| p.wins == 0));
            g.tick(end + 4000);
        }
        for win in 1..=n / 2 + 1 {
            let at = g.start.unwrap() + 1;
            g.players[1].hp = 1;
            land(&mut g, 0, 1, at);
            assert_eq!(g.players[0].wins, u16::from(win));
            if win > n / 2 {
                assert_eq!(g.result.as_ref().unwrap().winners, vec![1]);
                break;
            }
            assert!(g.result.is_none());
            assert_eq!(g.phase(at), (6, 4000));
            assert_eq!(g.raw_frame(at)[17], 6);
            assert!(g.players[0].won);
            g.update_input(1, throw(win.into()), at + 100);
            g.tick(at + 4000);
            assert_eq!(g.phase(at + 4000), (1, 3000));
            assert!(g.balls.is_empty());
            assert!(
                g.players
                    .iter()
                    .all(|p| p.hp == 5 && p.input.flags == 0 && p.kos == 0 && p.ammo == AMMO)
            );
        }
    }
}
#[test]
fn endless_team_bonus_is_one_heart_and_survives_respawn() {
    let rules = Rules::select(Mode::Team, Some(1), 0, Some(2)).unwrap();
    let mut g = Match::room(9, 888888, rules, vec![1, 2, 3, 4], T - 3000);
    for id in 1..=4 {
        g.ready(id, T - 3000)
    }
    g.players[0].hp = 3;
    g.retire(3, T);
    assert_eq!(g.players[0].hp, 4);
    assert_eq!(g.players[1].hp, 5);
    g.balance();
    assert_eq!(g.players[0].hp, 4);
    g.revive(0, T + 2000);
    assert_eq!(g.players[0].hp, 6);
    for i in 1..=9 {
        let end = g.end;
        g.score = [10, 4];
        g.tick(end);
        assert_eq!(g.players[0].wins, i);
        assert_eq!(g.phase(end), (6, 4000));
        g.tick(end + 4000);
        assert!(g.result.is_none());
        assert_eq!(g.players[0].hp, 6);
        assert_eq!(g.round, i + 1);
        assert_eq!(g.score, [0, 0]);
    }
    g.retire(2, g.end - 1000);
    assert_eq!(g.players[0].hp, 5);
    assert!(!g.players[0].bonus);
}
#[test]
fn practice_can_add_a_partner_and_preserves_round_during_an_interruption() {
    let rules = Rules::select(Mode::Practice, Some(2), 3, None).unwrap();
    let mut g = Match::room(100, 421254, rules, vec![1], T - 3000);
    g.ready(1, T - 3000);
    assert!(g.open(Mode::Practice, T));
    g.add(2, T);
    g.ready(2, T);
    assert_eq!(g.players[2].team, 1);
    assert!(!g.open(Mode::Practice, T));
    g.players[1].hp = 1;
    land(&mut g, 2, 1, T + 2000);
    assert_eq!(g.phase(T + 2000), (6, 4000));
    assert!(g.players[0].won && g.players[2].won);
    g.missing(2, T + 2200);
    g.ready(2, T + 4200);
    assert_eq!(g.phase(T + 4200), (6, 3800));
    g.tick(T + 8000);
    assert_eq!(g.round, 2);
    assert_eq!(g.players[0].wins, 1);
}
#[test]
fn actual_throws_can_be_dodged_but_neither_state_is_invulnerable() {
    fn remaining(map: usize, pitch: f64, flags: u8) -> u8 {
        let mut g = game(Mode::Duel);
        g.rules.map = map;
        for (i, p) in g.players.iter_mut().enumerate() {
            p.p = Position {
                x: if i == 0 { -3. } else { 3. },
                y: 0.,
                z: 0.,
            };
            p.shield = 0;
            p.last_input = T;
            p.input = if i == 0 {
                Input { pitch, ..throw(1) }
            } else {
                Input {
                    flags,
                    ..Default::default()
                }
            };
        }
        for n in 1..=13 {
            g.players[1].last_input = T + 50 * n;
            g.advance(T + 50 * n, TICK, true);
        }
        assert_eq!(g.players[0].ammo, AMMO - 1);
        g.players[1].hp
    }
    for map in 0..RINK.maps.len() {
        // Same origin, 6 m lane, pitch, clock and ammo. Only the defender's
        // real input changes. Check both misses and hits through the HP path.
        for (pitch, flag, wrong_dodge) in [(-0.038, 64, 32), (0.16, 32, 64)] {
            assert_eq!(remaining(map, pitch, 0), HP - 1);
            assert_eq!(remaining(map, pitch, flag), HP);
            assert_eq!(remaining(map, pitch, wrong_dodge), HP - 1);
        }
    }
}

#[test]
fn both_sides_can_walk_all_stairs_jump_land_block_and_drop() {
    for (index, m) in RINK.maps.iter().enumerate() {
        assert_eq!(m.platforms.len(), 4 * 9);
        for platform in m.platforms.chunks_exact(9) {
            let [x, z, w, d, h] = platform[0];
            let [sx, sz, _, _, _] = platform[8];
            let len = (x - sx).hypot(z - sz);
            let dx = (x - sx) / len;
            let dz = (z - sz) / len;
            let mut a = Fighter::new(
                1,
                0,
                Rules {
                    map: index,
                    ..Rules::duel()
                },
            );
            a.ready = true;
            a.p = Position {
                x: sx - dx,
                y: 0.,
                z: sz - dz,
            };
            a.input.yaw = dx.atan2(-dz);
            a.input.flags = 1 | 16;
            let mut steps = 0;
            for _ in 0..40 {
                a.last_input = T;
                let old = a.p.y;
                a.advance(m, T, TICK);
                if a.p.y > old {
                    steps += 1;
                }
                assert!(a.p.y - old <= CLIMB + 1e-6);
                if a.p.distance2(Position { x, y: h, z }) < 0.15 {
                    break;
                }
            }
            assert_eq!(steps, 8, "{}", m.name);
            assert_eq!(a.p.y, h);
            assert!(solid(m, Position { x, y: h - 0.2, z }));
            assert!(!solid(m, a.muzzle()));
            // A real ball hits the deck edge before reaching someone behind it.
            let mut shot = snowball(&a);
            shot.p = Position {
                x: x - w * 0.5 - 0.5,
                y: h - 0.3,
                z,
            };
            assert_eq!(shot.fly(m, &[], 0.05), Some(None));
            a.input.flags = 64;
            a.advance(m, T, TICK);
            assert!(a.p.y > h);
            for _ in 0..20 {
                a.advance(m, T, TICK);
            }
            assert_eq!((a.p.y, a.vy), (h, 0.));
            a.input.flags = 1;
            for _ in 0..36 {
                a.advance(m, T, TICK);
            }
            assert_eq!(a.p.y, 0.);
            // A player at the back wall cannot climb without the stairs.
            let offset = if dx.abs() > 0.5 { w * 0.5 } else { d * 0.5 };
            a.p = Position {
                x: x + dx * (offset + 0.6),
                z: z + dz * (offset + 0.6),
                y: 0.,
            };
            a.input.yaw = (-dx).atan2(dz);
            a.input.flags = 1 | 64;
            for _ in 0..20 {
                a.advance(m, T, TICK);
            }
            assert_eq!(a.p.y, 0.);
            assert!(a.p.distance2(Position { x, z, y: 0. }) >= offset * offset)
        }
    }
}

#[test]
fn practice_clock_uses_real_partners_not_their_substitutes() {
    let mut g = game(Mode::Practice);
    g.fill(T + 1);
    assert_eq!(g.players.len(), 3);
    assert!(g.players[2].robot);
    g.players[0].hp = 1;
    g.players[1].hp = 2;
    g.players[2].hp = 5;
    g.tick(g.end);
    assert_eq!(g.result.as_ref().unwrap().winners, [BOT]);
    assert_eq!(g.rounds_log[0]["score"], serde_json::json!([1, 1, 2]));
    let mut g = game(Mode::Practice);
    g.add(2, T);
    g.ready(2, T);
    g.players[0].hp = 1;
    g.players[1].hp = 3;
    g.players[2].hp = 5;
    g.tick(g.end);
    assert!(g.result.as_ref().unwrap().winners.is_empty());
    assert_eq!(g.rounds_log[0]["score"], serde_json::json!([6, 2, 3]));
}
#[test]
fn round_lines_separate_cooldown_blocks_and_damage() {
    let mut g = game(Mode::Duel);
    g.rules.rounds = 3;
    g.players[0].input = throw(1);
    let a = g.players[0].shoot(T, 1).unwrap();
    g.land(a, Some(1), T);
    g.players[0].input = throw(2);
    assert!(g.players[0].shoot(T + 200, 2).is_none());
    g.players[0].input = throw(3);
    let b = g.players[0].shoot(T + 600, 2).unwrap();
    g.land(b, Some(1), T + 600);
    assert_eq!(g.players[0].totals(), [0, 0, 2, 1, 1]);
    g.tick(g.end);
    assert_eq!(g.rounds_log.len(), 1);
    assert_eq!(g.rounds_log[0]["reason"], "time");
    g.tick(g.end + 4000);
    assert_eq!(g.players[0].totals(), [0, 0, 2, 1, 1]);
    g.players[1].hp = 1;
    g.players[0].input = throw(4);
    let at = g.start.unwrap() + 1;
    let c = g.players[0].shoot(at, 3).unwrap();
    g.land(c, Some(1), at);
    assert_eq!(g.players[0].totals(), [1, 0, 3, 2, 1]);
    assert_eq!(g.players[1].totals(), [0, 1, 0, 0, 0]);
    assert_eq!(g.rounds_log.len(), 2);
    assert_eq!(g.rounds_log[1]["reason"], "score");
    assert_eq!(g.lines()[0][2], serde_json::json!([1, 0, 3, 2, 1]));
}
