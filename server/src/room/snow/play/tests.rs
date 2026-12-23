use super::*;
use std::f64::consts::FRAC_PI_2;
const T: i64 = 10_000;

fn game(mode: Mode) -> Match {
    let mut g = Match::create(7, mode, (1..=mode.capacity() as u16).collect(), T - 3000);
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
    for i in 0..8 {
        let (mut p, _) = spawn(i);
        let q = p;
        bound(&mut p);
        assert_eq!(q.distance2(p), 0.);
        assert!(!solid(Position { y: 1., ..p }));
    }
    let mut g = game(Mode::Duel);
    g.players[0].p.z = -3.55;
    g.players[1].p = Position {
        x: -2.,
        y: 0.,
        z: -3.55,
    };
    let mut b = snowball(&g.players[0]);
    assert_eq!(b.fly(&g.players, 0.45), Some(None));
    assert!(b.p.x < -6.8);
    let mut p = g.players[0].p;
    p.x = -6.84;
    bound(&mut p);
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
    assert_eq!(v.len(), 23 + 24 * 2 + 16);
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
    let mut a = Fighter::new(1, 0, Mode::Duel);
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
    assert_eq!(b.fly(&g.players, 0.3), Some(Some(1)));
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
    assert!(!intermission(MIDNIGHT - 90001));
    assert!(intermission(MIDNIGHT - 90000));
    assert!(!intermission(MIDNIGHT + 65000));
    g.tick(MIDNIGHT - 10000);
    assert_eq!(g.result.unwrap().reason, "show");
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
