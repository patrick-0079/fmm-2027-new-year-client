//! Reproducible balance sampling. Uses the real bot policy, board generator,
//! deadlines and events with a virtual 100 ms tick, without networking or I/O.
use super::*;

#[test]
#[ignore = "deterministic balance study: cargo test --release property::simulation -- --ignored --nocapture"]
fn balance() {
    const N: usize = 120;
    for (m, seats, teams, minutes, pack, cash) in [
        (Map::Town, 4, false, 30, Pack::Normal, 10000),
        (Map::Meadow, 4, false, 30, Pack::Normal, 10000),
        (Map::Ice, 4, false, 30, Pack::Normal, 10000),
        (Map::Random, 2, false, 15, Pack::Off, 5000),
        (Map::Random, 6, false, 15, Pack::Party, 20000),
        (Map::Random, 4, true, 30, Pack::Normal, 10000),
        (Map::Random, 6, true, 30, Pack::Normal, 10000),
        (Map::Random, 3, true, 30, Pack::Normal, 10000),
        (Map::Random, 5, true, 30, Pack::Normal, 10000),
        (Map::Random, 4, false, 0, Pack::Normal, 10000),
    ] {
        let rules = Rules {
            map: m,
            seats,
            minutes,
            teams,
            cards: pack,
            cash,
            ..Rules::default()
        };
        let (mut wins, mut first, mut early, mut any_out, mut expired) = ([0.0; 6], 0.0, 0, 0, 0);
        let (mut rounds, mut occupancy, mut duration, mut mortgaged) = (vec![], 0., vec![], 0);
        let until = if minutes == 0 {
            3_600_000
        } else {
            minutes as i64 * 60_000
        };
        for trial in 0..N {
            let mut g = Game::deal(rules, 0, 0x531a_0000 + trial as u64);
            let start = g.current;
            for at in (0..=until).step_by(100) {
                if g.tick(at, [true; 6]) && g.result.is_some() {
                    break;
                }
            }
            rounds.push(g.round);
            any_out += usize::from(g.alive().count() < seats);
            occupancy += g.plots.iter().flatten().count() as f64
                / g.tiles.iter().filter(|t| t.site == Site::Plot).count() as f64;
            mortgaged += g.plots.iter().flatten().filter(|d| d.lien).count();
            assert!(
                g.players
                    .iter()
                    .all(|p| p.cash >= 0 && p.savings >= 0 && p.hand.len() <= 6)
            );
            let Some(r) = &g.result else {
                assert_eq!(minutes, 0);
                expired += 1;
                continue;
            };
            early += usize::from(r["reason"] == "最后幸存");
            duration.push(r["duration"].as_i64().unwrap() / 1000);
            let w = r["winners"].as_array().unwrap();
            assert!(!w.is_empty());
            let mut groups = vec![];
            for v in w {
                let group = g.group(v.as_u64().unwrap() as usize);
                if !groups.contains(&group) {
                    groups.push(group)
                }
            }
            for k in &groups {
                let share = 1. / groups.len() as f64;
                if *k == g.group(start) {
                    first += share
                }
                wins[*k] += share;
            }
        }
        rounds.sort();
        duration.sort();
        println!(
            "sample {}",
            json!({"rules":rules,"games":N,"lastSurvivor":early,"noResultAt60m":expired,"atLeastOneBankruptcy":any_out,
        "medianRounds":rounds[N/2],"meanCoveragePct":(occupancy*100./N as f64).round(),
        "mortgagedAtEnd":mortgaged,"medianSecondsCompleted":duration.get(duration.len()/2),
        "startingGroupWins":first,"wins":wins})
        );
    }
}
