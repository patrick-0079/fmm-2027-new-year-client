use super::*;
fn start(map: Map, n: usize) -> Game {
    Game::deal(
        Rules {
            map,
            seats: n,
            ..Rules::default()
        },
        0,
        2412,
    )
}
#[test]
fn compact_roads_are_connected_and_reversible() {
    for (map, len, plots, forks) in [
        (Map::Town, 48, 24, 3),
        (Map::Ice, 44, 20, 2),
        (Map::Meadow, 56, 28, 5),
    ] {
        let g = start(map, 4);
        assert_eq!(g.tiles.len(), len);
        assert_eq!(
            g.tiles.iter().filter(|t| t.site == Site::Plot).count(),
            plots
        );
        assert_eq!(g.tiles.iter().filter(|t| t.alt.is_some()).count(), forks);
        for (i, t) in g.tiles.iter().enumerate() {
            for j in [Some(t.next), t.alt].into_iter().flatten() {
                let dst = &g.tiles[j];
                assert!(dst.prev == i || dst.back == Some(i));
                assert!((dst.x - t.x).pow(2) + (dst.z - t.z).pow(2) <= 160)
            }
            let mut pos = i;
            for _ in 0..=len {
                if pos == 0 {
                    break;
                }
                pos = g.tiles[pos].next;
            }
            assert_eq!(pos, 0);
            for u in &g.tiles[..i] {
                assert!(
                    (u.x - t.x).abs() >= 10 || (u.z - t.z).abs() >= 10,
                    "overlap {:?} {:?}",
                    t,
                    u
                )
            }
        }
    }
}

fn active(g: &mut Game, i: usize) {
    g.current = i;
    g.starter = i;
    g.begin(0);
}
fn deed(i: usize, level: usize) -> Option<Deed> {
    Some(Deed {
        owner: i,
        level,
        lien: false,
    })
}

#[test]
fn rules_prices_rents_debt_and_team_settlement() {
    for n in 0..=8 {
        assert_eq!(
            Rules {
                seats: n,
                ..Default::default()
            }
            .valid(),
            (2..=6).contains(&n)
        )
    }
    assert!(
        !Rules {
            minutes: 10,
            ..Default::default()
        }
        .valid()
    );
    assert!(
        !Rules {
            cash: -1,
            ..Default::default()
        }
        .valid()
    );
    let mut g = start(Map::Town, 4);
    active(&mut g, 0);
    assert_eq!(g.tiles[1].price(), 800);
    for (l, expected) in [120, 240, 440, 720].into_iter().enumerate() {
        g.plots[1] = deed(1, l);
        assert_eq!(g.rent(1, 0), expected)
    }
    g.plots[3] = deed(1, 0);
    assert_eq!(g.rent(1, 0), 900);
    g.round = 5;
    assert_eq!(g.multiplier(), 100);
    g.round = 6;
    assert_eq!(g.rent(1, 0), 1035);
    g.round = 100;
    assert_eq!(g.multiplier(), 250);
    g.settings.inflation = Inflation::Off;
    assert_eq!(g.rent(1, 0), 900);
    g.players[0].cash = 0;
    g.players[0].savings = 200;
    g.plots[5] = deed(0, 0);
    assert_eq!(g.charge(0, 600, 10), 600);
    assert!(g.plots[5].unwrap().lien);
    assert_eq!(g.rent(5, 10), 0);
    assert_eq!(g.assets(0), 800);
    assert_eq!(g.charge(0, 900, 20), 800);
    assert!(g.players[0].bust && g.plots[5].is_none());
    g.settings.teams = true;
    g.players[1].cash = 250;
    g.players[2].cash = 16000;
    g.finish(70, "限时结束");
    assert_eq!(g.result.unwrap()["winners"], json!([0, 2]));
}

#[test]
fn dice_forks_bells_snow_and_no_consecutive_lock() {
    let mut g = start(Map::Town, 3);
    active(&mut g, 0);
    g.players[0].pos = 35;
    g.players[0].hand = vec![0, 1, 2];
    assert!(g.apply(0, 2, 0));
    assert_eq!(g.motion.path, [35, 0, 1]);
    assert_eq!(g.players[0].cash, 11500);
    assert_eq!(g.players[0].hand, [1, 2]);
    assert!(!g.apply(0, 0, 0));
    g.tick(1300, [false; 6]);
    assert_eq!(g.phase, Phase::Plot);
    assert!(g.apply(0, 0, 1301));
    assert_eq!(g.plots[1].unwrap().owner, 0);
    assert_eq!(g.players[0].cash, 10700);
    assert!(!g.apply(0, 0, 1302));
    active(&mut g, 0);
    g.players[0].pos = 6;
    g.roll(0, 4, 10);
    g.tick(1000, [false; 6]);
    assert_eq!(g.phase, Phase::Fork);
    assert!(!g.apply(0, 2, 1020));
    assert!(g.apply(0, 1, 1020));
    assert_eq!(g.motion.path, [7, 36, 37, 38]);
    active(&mut g, 0);
    g.players[0].pos = 10;
    g.reverse = true;
    g.remaining = 2;
    g.walk(None, vec![], 2000);
    g.tick(2001, [false; 6]);
    assert_eq!(g.phase, Phase::Fork);
    assert!(g.apply(0, 1, 2002));
    assert_eq!(g.motion.path, [10, 39, 38]);
    active(&mut g, 0);
    g.players[0].pos = 0;
    g.traps[1] = Some(2);
    g.roll(0, 3, 0);
    assert_eq!(g.players[0].pos, 1);
    assert!(!g.can_limit(0, 2));
    g.round = 2;
    g.players[0].freeze = true;
    g.begin(100);
    assert!(!g.players[0].freeze);
    assert!(g.can_limit(0, 3));
    g.players[0].pos = 1;
    g.traps[2] = Some(6);
    g.roll(0, 3, 0);
    assert_eq!(g.players[0].pos, 4);
}

#[test]
fn all_twenty_cards_can_resolve_and_defenses_do_not_loop() {
    for card in 0..20 {
        let mut g = start(Map::Meadow, 2);
        active(&mut g, 0);
        g.players[0].hand = vec![card];
        g.players[1].hand = vec![9];
        g.players[1].pos = 2;
        g.plots[1] = deed(0, 0);
        g.plots[3] = deed(1, 2);
        g.traps[5] = Some(1);
        if card == 5 {
            g.players[0].pos = 3;
            g.players[0].auto_rent = false;
            g.plot(0);
            assert_eq!(g.phase, Phase::Defend);
            assert!(g.apply(0, 0, 2300));
            assert_eq!(g.players[0].cash, 10000);
        } else if card == 15 || card == 16 {
            active(&mut g, 1);
            g.players[1].hand = vec![11, 16];
            g.players[0].auto_guard = false;
            g.use_card(0, 0, 0);
            assert_eq!(g.phase, Phase::Defend);
            assert!(!g.apply(1, 0, 1000));
            assert!(g.apply(0, 0, 1100));
            assert_eq!(g.players[1].freeze, card == 16);
            assert!(!g.players[0].freeze);
            assert_eq!(g.players[1].hand, vec![16]);
            assert_eq!(g.deadline, 21100);
        } else {
            assert!(g.apply(0, 1, 0), "unusable card {card}");
            assert!(g.used);
            match card {
                0 => assert_eq!(g.motion.dice, [1]),
                1 => assert_eq!(g.motion.dice.len(), 2),
                2 => assert!(g.reverse),
                3 => assert!(g.motion.warp && g.players[0].pos > 0),
                4 => assert_eq!((g.players[0].pos, g.players[1].pos), (2, 0)),
                6 => assert!(g.players[0].rent2),
                7 => assert_eq!(g.buy_price(0, 3), 400),
                8 => assert_eq!(g.plots[1].unwrap().level, 1),
                9 => assert_eq!(g.players[0].cash, 10800),
                10 => assert_eq!(g.traps[1], Some(0)),
                11 => assert!(g.players[1].freeze),
                12 => assert_eq!(g.plots[3].unwrap().level, 1),
                13 => assert!(g.players[1].silent),
                14 => assert_eq!(g.players[0].hand, [9]),
                17 => assert_eq!(g.traps[5], None),
                18 => assert_eq!(g.players[0].lucky, 2),
                19 => assert_eq!(g.players[0].hand.len(), 1),
                _ => unreachable!(),
            }
            assert!(
                !g.choices(0)
                    .iter()
                    .any(|a| matches!(a, Choice::Card { .. }))
            );
        }
    }
}

#[test]
fn holiday_time_does_not_consume_turn_or_match_deadlines() {
    let at = 123_000;
    let mut g = Game::deal(Rules::default(), at, 123);
    let index = g.current;
    assert!(!g.tick(at + 2999, [false; 6]));
    g.shift(310_000);
    let now = at + 313_000;
    assert_eq!(g.deadline - now, 17_000);
    assert_eq!(g.end.unwrap() - now, 1_797_000);
    assert!(g.apply(index, 0, now + 1));
}
#[test]
fn shop_displays_unaffordable_items_only_to_the_buyer() {
    let mut g = start(Map::Town, 3);
    active(&mut g, 0);
    g.players[0].pos = g.tiles.iter().position(|t| t.site == Site::Shop).unwrap();
    g.players[0].cash = 0;
    g.landed(100);
    let buyer = g.view(0, 100);
    assert_eq!(buyer["offers"].as_array().unwrap().len(), 3);
    assert_eq!(buyer["choices"], json!([{"op":"skip"}]));
    assert!(g.view(1, 100).get("offers").is_none());
    assert!(g.gallery(100).get("offers").is_none());
    assert!(!g.apply(0, 1, 110));
    assert!(g.apply(0, 0, 120));
    assert!(g.view(0, 120).get("offers").is_none());
}
#[test]
fn private_moves_meteor_bankruptcy_and_timeouts() {
    let mut g = start(Map::Ice, 3);
    active(&mut g, 0);
    g.players[0].hand = vec![6, 7, 9, 16, 18, 19];
    g.players[1].hand = vec![];
    let view = g.view(1, 10);
    assert!(view["players"][0].get("hand").is_none());
    assert_eq!(view["choices"], json!([]));
    assert!(!g.apply(1, 0, 100));
    assert!(!g.apply(0, 99, 100));
    g.announce(Event::Stars, 20);
    let step = g.step;
    assert!(g.apply(0, 10, 100));
    assert_eq!(g.step, step);
    assert_eq!(g.players[0].hand, [7, 9, 16, 18, 19, 10]);
    assert!(!g.apply(0, 0, 110));
    assert!(g.apply(1, 13, 120));
    assert!(g.tick(13_000, [false; 6]));
    assert_eq!(g.players[1].hand, [13]);
    active(&mut g, 0);
    g.tick(20_000, [false; 6]);
    assert_eq!(g.players[0].strikes, 1);
    g.done(30_000);
    g.begin(30_010);
    g.tick(50_020, [false; 6]);
    assert!(g.players[0].auto);
    g.reconnect(0);
    assert!(!g.players[0].auto);
    active(&mut g, 0);
    g.charge(0, 60_000, 0);
    g.charge(1, 60_000, 0);
    g.done(0);
    assert_eq!(g.result.unwrap()["winners"], json!([2]));
}
#[test]
fn mixed_bot_games_reach_a_result_without_deadlocks() {
    for seed in 0..36 {
        let settings = Rules {
            seats: 2 + seed as usize % 5,
            minutes: 15,
            cash: [5000, 10000, 20000][seed as usize % 3],
            teams: seed % 2 == 1,
            cards: [Pack::Party, Pack::Off, Pack::Normal][seed as usize % 3],
            ..Default::default()
        };
        let mut g = Game::deal(settings, 0, seed);
        for at in (0..=900_000).step_by(250) {
            if g.tick(at, [true; 6]) {
                assert!(g.players.iter().all(|p| p.hand.len() <= 6
                    && p.cash >= 0
                    && p.savings >= 0
                    && p.pos < g.tiles.len()));
                assert!(
                    g.plots
                        .iter()
                        .flatten()
                        .all(|d| d.level <= 3 && !g.players[d.owner].bust)
                );
                if settings.cards == Pack::Off {
                    assert!(g.players.iter().all(|p| p.hand.is_empty()))
                }
            }
            if g.result.is_some() {
                break;
            }
        }
        assert!(g.result.is_some());
        assert!(g.round > 1);
        assert!(!g.result.unwrap()["winners"].as_array().unwrap().is_empty());
    }
}

// Deliberately emit multiple updates at exactly the same millisecond. The
// action token authorizes one choice per player. It is not a frame number.
#[test]
fn simultaneous_wishes_are_distinct_ordered_public_updates() {
    let mut g = start(Map::Town, 4);
    for p in &mut g.players {
        p.hand.clear()
    }
    g.announce(Event::Stars, 1000);
    let token = g.step;
    let mut snapshots = vec![];
    for (n, seat) in [2usize, 0, 3, 1].into_iter().enumerate() {
        assert_eq!(g.step, token);
        assert!(g.apply(seat, n + 10, 1001));
        let mut expected = g.gallery(1001);
        let hands = expected
            .as_object_mut()
            .unwrap()
            .remove("visibleHands")
            .unwrap();
        assert_eq!(hands[seat], json!([n + 10]));
        for i in 0..4 {
            let mut personal = g.view(i, 1001);
            assert_eq!(personal["hand"], hands[i]);
            let map = personal.as_object_mut().unwrap();
            assert!(expected.get("shieldFirst").is_none());
            for k in ["choices", "hand", "autoRent", "autoGuard", "shieldFirst"] {
                map.remove(k).unwrap();
            }
            assert_eq!(personal, expected, "seat {i}, broadcast {n}");
        }
        if n < 3 {
            assert_eq!(g.step, token);
            assert!(!g.apply(seat, 1, 1001));
            assert_eq!(g.gallery(1001)["visibleHands"], hands);
        }
        snapshots.push(expected);
    }
    assert_ne!(g.step, token);
    assert_ne!(snapshots[0], snapshots[1]);
    assert_ne!(snapshots[1], snapshots[2]);
    assert_eq!(snapshots[0]["step"], snapshots[2]["step"]);
}

#[test]
fn a_restart_during_a_wish_preserves_all_hidden_answers_and_randomness() {
    for map in [Map::Town, Map::Meadow, Map::Ice] {
        let mut g = start(map, 4);
        for p in &mut g.players {
            p.hand.clear()
        }
        g.announce(Event::Stars, 1000);
        assert!(g.apply(3, 11, 1001));
        assert!(g.apply(0, 12, 1001));
        let raw = rmp_serde::to_vec_named(&g).unwrap();
        let mut again: Game = rmp_serde::from_slice(&raw).unwrap();
        assert!(again.rebuild_map());
        assert_eq!(g.gallery(1001), again.gallery(1001));
        assert!(!again.apply(3, 14, 1001));
        for game in [&mut g, &mut again] {
            assert!(game.apply(2, 15, 1001));
            assert!(game.apply(1, 0, 1001));
        }
        for t in (1001..=120_000).step_by(500) {
            assert_eq!(g.tick(t, [true; 6]), again.tick(t, [true; 6]));
            assert_eq!(g.gallery(t), again.gallery(t))
        }
    }
}

#[test]
fn manual_roadblock_uses_the_remaining_distance_once() {
    let mut g = start(Map::Town, 3);
    active(&mut g, 0);
    g.players[0].hand = vec![15, 16];
    g.players[0].auto_guard = false;
    g.traps[1] = Some(1);
    g.roll(0, 4, 10);
    assert_eq!(g.phase, Phase::Walking);
    assert_eq!(g.remaining, 3);
    assert!(!g.apply(0, 0, 400));
    let arrived = g.due;
    g.tick(arrived, [false; 6]);
    assert_eq!(g.phase, Phase::Defend);
    assert_eq!(g.choices(0), vec![Choice::Guard { card: 15 }, Choice::Skip]);
    assert!(!g.apply(1, 0, arrived + 100));
    let mut resumed: Game = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    assert!(resumed.rebuild_map());
    resumed.shift(310_000);
    assert!(resumed.apply(0, 0, arrived + 310_800));
    assert_eq!(resumed.deadline, TURN + 310_800);
    assert_eq!(resumed.players[0].hand, vec![16]);
    assert_eq!(resumed.players[0].pos, 4);
    assert_eq!(resumed.motion.path, vec![1, 2, 3, 4]);
    assert!(resumed.traps[1].is_none());
    assert!(!resumed.apply(0, 0, arrived + 310_801));
    assert!(g.tick(arrived + 5000, [false; 6]));
    assert_eq!(g.players[0].pos, 1);
    assert_eq!(g.remaining, 0);
    assert_eq!(g.players[0].hand, vec![15, 16]);
    assert!(!g.can_limit(0, 2));
}
#[test]
fn bell_precedes_lodge_and_silence_but_spends_the_active_card() {
    let mut g = start(Map::Meadow, 2);
    g.players[0].hand = vec![19, 9];
    g.players[0].rest = true;
    active(&mut g, 0);
    assert_eq!(g.choices(0), vec![Choice::Guard { card: 19 }, Choice::Skip]);
    assert!(g.apply(0, 0, 900));
    assert_eq!(g.players[0].hand.len(), 2);
    assert_eq!(g.choices(0), vec![Choice::Roll]);
    assert!(!g.players[0].rest);
    g.round = 3;
    g.players[0].silence_next = true;
    g.players[0].hand = vec![19];
    g.begin(1000);
    assert_eq!(g.phase, Phase::Defend);
    assert!(g.apply(0, 1, 1100));
    assert!(g.players[0].silent);
    assert_eq!(g.players[0].hand, vec![19]);
    assert_eq!(g.choices(0), vec![Choice::Roll]);
}
#[test]
fn guard_order_swap_and_remote_takeover() {
    let mut g = start(Map::Ice, 2);
    active(&mut g, 0);
    g.players[0].hand = vec![11, 4];
    g.players[1].hand = vec![15, 16];
    g.players[1].pos = 5;
    g.preferences(1, true, true, true, false, 0);
    g.use_card(0, 1, 10);
    assert_eq!(g.players[1].hand, vec![16]);
    assert!(!g.players[0].freeze && !g.players[1].freeze);
    active(&mut g, 0);
    g.use_card(0, 1, 20);
    assert_eq!(g.phase, Phase::Roll);
    assert_eq!(g.players[0].pos, 0);
    assert_eq!(g.players[1].pos, 5);
    g.players[0].hand = vec![15];
    g.players[0].auto_guard = false;
    g.traps[1] = Some(6);
    g.roll(0, 3, 30);
    g.tick(1000, [true; 6]);
    assert_eq!(g.phase, Phase::Defend);
    g.tick(2000, [true; 6]);
    assert!(g.players[0].hand.is_empty());
    assert_eq!(g.players[0].pos, 3);
}
#[test]
fn advertised_costs_and_receipts_match_the_ledger() {
    let mut g = start(Map::Town, 3);
    active(&mut g, 0);
    g.round = 6;
    g.hurry = true;
    g.effects.dark = 6;
    g.players[0].sale = true;
    g.players[0].rent2 = true;
    g.players[0].pos = 1;
    g.plots[3] = deed(0, 1);
    let before = g.view(0, 0);
    let price = &before["market"][0];
    assert_eq!(price[2], 400);
    assert_eq!(before["nextRaise"], 11);
    assert_eq!(price[6], 3);
    g.plot(0);
    assert!(g.apply(0, 0, 10));
    assert_eq!(price[3], g.rent(1, 10));
    active(&mut g, 0);
    g.plot(15);
    let next = g.market()[0].clone();
    assert!(g.apply(0, 0, 20));
    assert_eq!(next[3], g.rent(1, 20));
    assert_eq!(g.players[0].cash, 9200);
    g.settings.teams = true;
    g.players[1].cash = 41;
    g.players[1].savings = 60;
    g.players[1].pos = 1;
    g.players[1].hand.clear();
    active(&mut g, 1);
    g.plot(100);
    let bill = g.bills[1].as_ref().unwrap();
    assert_eq!(bill.paid, 101);
    assert_eq!(bill.cash + bill.savings, 101);
    assert_eq!(bill.rebate, next[3].as_i64().unwrap() as i32 * 40 / 100);
    assert_eq!(g.players[0].cash, 9200 + bill.rebate + bill.paid);
    assert!(g.players[1].bust);
    assert!(g.gallery(101).get("shieldFirst").is_none());
}

#[test]
fn freeze_is_one_step_even_on_stations_and_slopes() {
    for site in [Site::Station, Site::Slide] {
        let mut g = start(Map::Meadow, 2);
        g.players[0].freeze = true;
        active(&mut g, 0);
        let tile = g.tiles.iter().position(|s| s.site == site).unwrap();
        g.players[0].pos = tile;
        g.landed(120);
        assert_eq!(g.phase, Phase::End);
        assert_eq!(g.players[0].pos, tile);
        assert!(!g.players[0].freeze);
    }
}
