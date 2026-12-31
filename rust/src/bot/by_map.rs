//! Numbers that were learned on a single map. They take the place of those in `learned.rs` there.
#![cfg_attr(rustfmt, rustfmt_skip)]

use super::learned::Weights;

/// For each map in the order of `BOARDS`: games of 2, of 2 with all changed cards, of 3, 4 and 5. `None`: the numbers for all maps.
pub static BY_MAP: [[Option<Weights>; 5]; 6] = [
    // Tharsis
    [Some(THARSIS_2), Some(THARSIS_2C), Some(THARSIS_3), Some(THARSIS_4), Some(THARSIS_5)],
    // Hellas
    [Some(HELLAS_2), Some(HELLAS_2C), Some(HELLAS_3), Some(HELLAS_4), Some(HELLAS_5)],
    // Elysium
    [Some(ELYSIUM_2), Some(ELYSIUM_2C), Some(ELYSIUM_3), Some(ELYSIUM_4), Some(ELYSIUM_5)],
    // Utopia
    [Some(UTOPIA_2), Some(UTOPIA_2C), Some(UTOPIA_3), Some(UTOPIA_4), Some(UTOPIA_5)],
    // Vastitas
    [Some(VASTITAS_2), Some(VASTITAS_2C), Some(VASTITAS_3), Some(VASTITAS_4), Some(VASTITAS_5)],
    // Cimmeria
    [Some(CIMMERIA_2), Some(CIMMERIA_2C), Some(CIMMERIA_3), Some(CIMMERIA_4), Some(CIMMERIA_5)],
];

/// For Tharsis with 2 players.
const THARSIS_2: Weights = Weights {
    length: -0.19502, discount: 0.85409, closing: 0.67016, hurry: 40.0, cash: 3.124, vp_end: 15.56477, vp_fade: 0.76681, prod_mc: 2.22312,
    goods: 1.78857, own_tile: 2.82151, steel: 0.83233, titanium: 0.86821, idle_metal: 0.99795, plant: 1.29548, heat: 0.39497, energy_extra: 0.30273,
    energy_loss: 1.33984, card: 7.97408, card_half: 0.08043, hand_full: 0.005, keep_bonus: 3.7692, hurt: 0.70936, lead: 5.19764, lead_more: 4.47431,
    see_shield: 1.0, spare_own: 1.0, guard: 1.05373, money_last: 1.02368, adjacency: 0.66713, greenery_adj: 0.44338, ocean_spot: 8.103,
    ocean_pays: 1.65404, milestone: 0.69599, milestone_curve: 7.2591, award_weight: 0.46599, award_edge: 0.49497, award_margin: 3.09083,
    award_hope: 0.44176, award_push: 1.62951, project_goals: 1.02521, stored_goal: 0.99834, stock_goal: 1.02176, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.39105, action_use: 0.42295, draw_use: 0.79026, animal_use: 1.18822, tag_science: 8.97685, tag_jovian: 0.59867,
    tag_earth: 2.94616, tag_plant: 3.38369, tag_microbe: 0.35217, tag_other: 1.22369, tag_power: 0.29891, see_easier: 1.0, saving: 0.999,
    tag_wait: 0.5373, tag_trust: 0.97455, wait_trust: 0.99518, wait: 0.99204, own_plants: 0.87518, handful: 0.21561, hungry: 0.80571,
    enable: 0.39813, taste: 0.97215, corp: 0.97093, draft: 0.67255, dear_buy: 1.39846, buy_margin: 0.03032, buy_hand: 0.63292, buy_rich: 0.08147,
    buy_early: 0.25285, buy_reserve: 6.75607, buy_pressure: 2.32068, metal_fit: 0.36754, rate_cheap: 1.0, dear_play: 1.6367, net: 0.59678,
    urgent: 1.32985, density: 0.47109, density_base: 5.69403, pass_at: 0.01185, project_shy: 2.38842, lean_tag: 1.4216, lean_low: 1.07532,
    plan: 0.53508, first_deny: 1.0, deny: 0.63395, deny_other: 0.12934,
};

/// For Tharsis with 2c players.
const THARSIS_2C: Weights = Weights {
    length: -0.41863, discount: 0.86156, closing: 0.69531, hurry: 40.0, cash: 2.6819, vp_end: 16.92565, vp_fade: 0.7918, prod_mc: 2.33953,
    goods: 1.62752, own_tile: 2.51791, steel: 0.78324, titanium: 0.82587, idle_metal: 0.97089, plant: 1.48663, heat: 0.46797, energy_extra: 0.29028,
    energy_loss: 1.0163, card: 5.09614, card_half: 0.08371, hand_full: 0.005, keep_bonus: 3.54753, hurt: 0.79577, lead: 4.45393, lead_more: 3.74851,
    see_shield: 1.0, spare_own: 1.0, guard: 1.09487, money_last: 0.80342, adjacency: 0.73909, greenery_adj: 0.43883, ocean_spot: 9.16407,
    ocean_pays: 2.89159, milestone: 0.69823, milestone_curve: 6.30012, award_weight: 0.49495, award_edge: 0.52314, award_margin: 3.39867,
    award_hope: 0.46108, award_push: 1.51333, project_goals: 1.08527, stored_goal: 1.05062, stock_goal: 1.16515, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.41637, action_use: 0.61304, draw_use: 0.77864, animal_use: 1.6278, tag_science: 4.78792, tag_jovian: 0.7249,
    tag_earth: 2.42447, tag_plant: 3.65551, tag_microbe: 0.09805, tag_other: 1.38888, tag_power: 0.33082, see_easier: 1.0, saving: 1.06984,
    tag_wait: 1.25387, tag_trust: 0.94979, wait_trust: 0.99459, wait: 0.94386, own_plants: 0.93309, handful: 0.19721, hungry: 0.94029,
    enable: 0.40451, taste: 0.90808, corp: 1.01439, draft: 0.64452, dear_buy: 1.57591, buy_margin: -0.41553, buy_hand: 0.90561, buy_rich: 0.06419,
    buy_early: 0.33357, buy_reserve: 7.0238, buy_pressure: 2.15626, metal_fit: 0.41221, rate_cheap: 1.0, dear_play: 1.64475, net: 0.7029,
    urgent: 1.19973, density: 0.43205, density_base: 5.99423, pass_at: 0.01034, project_shy: 3.02786, lean_tag: 2.15324, lean_low: 1.69596,
    plan: 0.83607, first_deny: 1.0, deny: 0.77171, deny_other: 0.18834,
};

/// For Tharsis with 3 players.
const THARSIS_3: Weights = Weights {
    length: -0.2506, discount: 0.86861, closing: 0.727, hurry: 25.0, cash: 2.91592, vp_end: 15.84625, vp_fade: 0.81471, prod_mc: 2.04745,
    goods: 1.78696, own_tile: 2.65276, steel: 0.82043, titanium: 0.84182, idle_metal: 0.99315, plant: 1.33826, heat: 0.49406, energy_extra: 0.33558,
    energy_loss: 1.21778, card: 4.99631, card_half: 0.14432, hand_full: 0.005, keep_bonus: 3.6978, hurt: 0.50611, lead: 4.49841, lead_more: 4.15763,
    see_shield: 1.0, spare_own: 1.0, guard: 1.23433, money_last: 0.83942, adjacency: 0.71663, greenery_adj: 0.38041, ocean_spot: 8.56129,
    ocean_pays: 2.70583, milestone: 0.77478, milestone_curve: 6.15439, award_weight: 0.604, award_edge: 0.63399, award_margin: 3.61119,
    award_hope: 0.51861, award_push: 1.27614, project_goals: 1.14099, stored_goal: 1.08119, stock_goal: 0.75696, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.53627, action_use: 0.48992, draw_use: 0.66644, animal_use: 1.58305, tag_science: 4.3095, tag_jovian: 0.69075,
    tag_earth: 2.62309, tag_plant: 3.1444, tag_microbe: 0.10329, tag_other: 1.36161, tag_power: 0.63406, see_easier: 1.0, saving: 0.99516,
    tag_wait: 1.28892, tag_trust: 0.95016, wait_trust: 1.0, wait: 0.98895, own_plants: 0.9182, handful: 0.19842, hungry: 0.93001, enable: 0.37138,
    taste: 0.90152, corp: 0.86388, draft: 0.76474, dear_buy: 1.46144, buy_margin: -0.67096, buy_hand: 0.98762, buy_rich: 0.03577,
    buy_early: 0.35659, buy_reserve: 6.4274, buy_pressure: 2.23449, metal_fit: 0.40931, rate_cheap: 1.0, dear_play: 1.73112, net: 0.65585,
    urgent: 1.27019, density: 0.41161, density_base: 5.59735, pass_at: 0.01621, project_shy: 2.60034, lean_tag: 2.02034, lean_low: 1.6978,
    plan: 0.85686, first_deny: 0.0, deny: 0.64277, deny_other: 0.15421,
};

/// For Tharsis with 4 players.
const THARSIS_4: Weights = Weights {
    length: -0.08314, discount: 0.86517, closing: 0.69536, hurry: 0.0, cash: 2.82296, vp_end: 16.50207, vp_fade: 0.8328, prod_mc: 2.00305,
    goods: 1.68905, own_tile: 2.61441, steel: 0.81261, titanium: 0.83774, idle_metal: 0.98979, plant: 1.18676, heat: 0.51201, energy_extra: 0.36635,
    energy_loss: 1.17631, card: 4.14469, card_half: 0.14306, hand_full: 0.005, keep_bonus: 3.45572, hurt: 0.37811, lead: 4.77222,
    lead_more: 4.11086, see_shield: 1.0, spare_own: 1.0, guard: 1.00521, money_last: 0.75459, adjacency: 0.73632, greenery_adj: 0.37351,
    ocean_spot: 8.25413, ocean_pays: 2.68923, milestone: 0.80705, milestone_curve: 4.65882, award_weight: 0.65229, award_edge: 0.66978,
    award_margin: 3.58994, award_hope: 0.47941, award_push: 1.26308, project_goals: 1.0502, stored_goal: 0.97954, stock_goal: 0.73727, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.72989, action_use: 0.45355, draw_use: 0.60169, animal_use: 1.33768, tag_science: 3.55017,
    tag_jovian: 0.51026, tag_earth: 2.78946, tag_plant: 3.74939, tag_microbe: 0.0611, tag_other: 1.39016, tag_power: 0.53956, see_easier: 1.0,
    saving: 1.06971, tag_wait: 1.32358, tag_trust: 0.95223, wait_trust: 0.99981, wait: 0.95211, own_plants: 0.9421, handful: 0.22327,
    hungry: 0.94247, enable: 0.3745, taste: 0.84621, corp: 0.76957, draft: 0.71487, dear_buy: 1.46227, buy_margin: -0.05463, buy_hand: 1.19255,
    buy_rich: 0.02147, buy_early: 0.34946, buy_reserve: 7.33225, buy_pressure: 2.35592, metal_fit: 0.41681, rate_cheap: 1.0, dear_play: 1.87943,
    net: 0.61716, urgent: 1.37146, density: 0.4259, density_base: 6.23548, pass_at: 0.03465, project_shy: 2.77067, lean_tag: 2.08514,
    lean_low: 1.67841, plan: 0.90638, first_deny: 1.0, deny: 0.52572, deny_other: 0.17628,
};

/// For Tharsis with 5 players.
const THARSIS_5: Weights = Weights {
    length: -0.08589, discount: 0.8596, closing: 0.6722, hurry: 0.0, cash: 2.65398, vp_end: 16.87588, vp_fade: 0.84028, prod_mc: 2.03361,
    goods: 1.6228, own_tile: 2.72845, steel: 0.82164, titanium: 0.8249, idle_metal: 0.97616, plant: 1.12374, heat: 0.53349, energy_extra: 0.38181,
    energy_loss: 1.19595, card: 3.86246, card_half: 0.1341, hand_full: 0.005, keep_bonus: 3.56358, hurt: 0.39104, lead: 4.24481, lead_more: 3.97398,
    see_shield: 1.0, spare_own: 1.0, guard: 0.81653, money_last: 0.74391, adjacency: 0.69353, greenery_adj: 0.36672, ocean_spot: 8.01119,
    ocean_pays: 2.80374, milestone: 0.83936, milestone_curve: 4.16164, award_weight: 0.63525, award_edge: 0.67217, award_margin: 3.43641,
    award_hope: 0.4902, award_push: 1.23306, project_goals: 1.06797, stored_goal: 1.0241, stock_goal: 0.74956, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.73187, action_use: 0.45982, draw_use: 0.60775, animal_use: 1.2497, tag_science: 3.44386, tag_jovian: 0.51909,
    tag_earth: 2.7575, tag_plant: 3.51115, tag_microbe: 0.11863, tag_other: 1.43665, tag_power: 0.45995, see_easier: 1.0, saving: 1.07815,
    tag_wait: 1.30427, tag_trust: 0.95655, wait_trust: 0.99976, wait: 0.9089, own_plants: 0.91138, handful: 0.22826, hungry: 0.94324,
    enable: 0.36914, taste: 0.76184, corp: 0.79819, draft: 0.73138, dear_buy: 1.53419, buy_margin: 0.2448, buy_hand: 1.28055, buy_rich: 0.02389,
    buy_early: 0.32629, buy_reserve: 7.57949, buy_pressure: 2.40526, metal_fit: 0.41707, rate_cheap: 1.0, dear_play: 1.78373, net: 0.66104,
    urgent: 1.27666, density: 0.40696, density_base: 5.74057, pass_at: 0.02477, project_shy: 2.63635, lean_tag: 2.00519, lean_low: 1.74882,
    plan: 0.79226, first_deny: 0.0, deny: 0.49583, deny_other: 0.17872,
};

/// For Hellas with 2 players.
const HELLAS_2: Weights = Weights {
    length: -0.38572, discount: 0.87322, closing: 0.66069, hurry: 40.0, cash: 3.32579, vp_end: 15.36308, vp_fade: 0.7891, prod_mc: 2.00011,
    goods: 1.70479, own_tile: 2.61091, steel: 0.76835, titanium: 1.00974, idle_metal: 0.99085, plant: 1.29117, heat: 0.35104, energy_extra: 0.36041,
    energy_loss: 1.52386, card: 7.6612, card_half: 0.10303, hand_full: 0.005, keep_bonus: 3.69461, hurt: 0.68599, lead: 5.39762, lead_more: 4.2267,
    see_shield: 1.0, spare_own: 1.0, guard: 1.03823, money_last: 1.04099, adjacency: 0.6126, greenery_adj: 0.40504, ocean_spot: 6.40493,
    ocean_pays: 1.90973, milestone: 0.71358, milestone_curve: 7.03778, award_weight: 0.43806, award_edge: 0.47686, award_margin: 2.81221,
    award_hope: 0.4639, award_push: 1.64044, project_goals: 1.03819, stored_goal: 0.97736, stock_goal: 0.96841, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.34849, action_use: 0.42435, draw_use: 0.8288, animal_use: 1.10799, tag_science: 9.81406, tag_jovian: 0.90108,
    tag_earth: 3.0898, tag_plant: 3.62248, tag_microbe: 0.43987, tag_other: 1.27436, tag_power: 0.3795, see_easier: 1.0, saving: 1.01829,
    tag_wait: 0.53786, tag_trust: 0.97268, wait_trust: 0.99885, wait: 0.97795, own_plants: 0.86453, handful: 0.22972, hungry: 0.85527,
    enable: 0.39059, taste: 0.97511, corp: 0.99281, draft: 0.70845, dear_buy: 1.471, buy_margin: -0.22775, buy_hand: 0.64396, buy_rich: 0.10282,
    buy_early: 0.28476, buy_reserve: 6.27356, buy_pressure: 2.28671, metal_fit: 0.33484, rate_cheap: 1.0, dear_play: 1.68553, net: 0.59941,
    urgent: 1.23868, density: 0.50805, density_base: 5.68904, pass_at: 0.01474, project_shy: 2.39365, lean_tag: 1.2881, lean_low: 0.98914,
    plan: 0.52575, first_deny: 1.0, deny: 0.66158, deny_other: 0.0936,
};

/// For Hellas with 2c players.
const HELLAS_2C: Weights = Weights {
    length: -0.43429, discount: 0.87786, closing: 0.6554, hurry: 40.0, cash: 2.78512, vp_end: 17.03193, vp_fade: 0.79757, prod_mc: 1.90876,
    goods: 1.43362, own_tile: 2.64119, steel: 0.77633, titanium: 1.12056, idle_metal: 0.99575, plant: 1.397, heat: 0.42316, energy_extra: 0.42408,
    energy_loss: 1.18868, card: 5.9329, card_half: 0.08207, hand_full: 0.005, keep_bonus: 3.68773, hurt: 0.73085, lead: 4.73726, lead_more: 4.14839,
    see_shield: 1.0, spare_own: 1.0, guard: 1.09892, money_last: 0.82846, adjacency: 0.64211, greenery_adj: 0.46698, ocean_spot: 6.03708,
    ocean_pays: 2.52667, milestone: 0.70387, milestone_curve: 6.77757, award_weight: 0.48183, award_edge: 0.4229, award_margin: 2.58351,
    award_hope: 0.54565, award_push: 1.44906, project_goals: 1.02615, stored_goal: 1.09127, stock_goal: 1.02491, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.16009, action_use: 0.60626, draw_use: 0.82765, animal_use: 1.54528, tag_science: 6.02807, tag_jovian: 1.21082,
    tag_earth: 2.55644, tag_plant: 3.8065, tag_microbe: 0.37502, tag_other: 1.47353, tag_power: 0.3729, see_easier: 1.0, saving: 1.03107,
    tag_wait: 1.12289, tag_trust: 0.95012, wait_trust: 0.99744, wait: 0.94376, own_plants: 0.93719, handful: 0.19487, hungry: 0.97945,
    enable: 0.40617, taste: 0.95078, corp: 1.01372, draft: 0.66169, dear_buy: 1.54468, buy_margin: -1.00634, buy_hand: 0.80193, buy_rich: 0.09877,
    buy_early: 0.35055, buy_reserve: 7.18268, buy_pressure: 2.17809, metal_fit: 0.37769, rate_cheap: 1.0, dear_play: 1.65909, net: 0.67426,
    urgent: 1.23344, density: 0.45505, density_base: 6.38266, pass_at: 0.02683, project_shy: 3.01605, lean_tag: 1.91546, lean_low: 1.74879,
    plan: 0.48855, first_deny: 1.0, deny: 0.72955, deny_other: 0.18943,
};

/// For Hellas with 3 players.
const HELLAS_3: Weights = Weights {
    length: -0.13251, discount: 0.88356, closing: 0.6653, hurry: 25.0, cash: 2.90201, vp_end: 16.62926, vp_fade: 0.81252, prod_mc: 1.71624,
    goods: 1.52671, own_tile: 2.59303, steel: 0.8043, titanium: 1.09241, idle_metal: 0.94174, plant: 1.32591, heat: 0.44192, energy_extra: 0.42958,
    energy_loss: 1.4333, card: 5.80316, card_half: 0.12769, hand_full: 0.005, keep_bonus: 3.70225, hurt: 0.47681, lead: 5.06951, lead_more: 4.27861,
    see_shield: 1.0, spare_own: 1.0, guard: 1.26356, money_last: 0.91945, adjacency: 0.63384, greenery_adj: 0.39557, ocean_spot: 5.79154,
    ocean_pays: 2.3572, milestone: 0.82709, milestone_curve: 5.03682, award_weight: 0.49317, award_edge: 0.4565, award_margin: 3.04979,
    award_hope: 0.54573, award_push: 1.26775, project_goals: 1.05155, stored_goal: 0.95354, stock_goal: 0.88111, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.30141, action_use: 0.50483, draw_use: 0.74094, animal_use: 1.67876, tag_science: 5.02243, tag_jovian: 0.88667,
    tag_earth: 2.97757, tag_plant: 3.83118, tag_microbe: 0.24185, tag_other: 1.46745, tag_power: 0.75444, see_easier: 1.0, saving: 1.10479,
    tag_wait: 1.1709, tag_trust: 0.95088, wait_trust: 0.99956, wait: 0.99329, own_plants: 0.94184, handful: 0.19264, hungry: 0.92362,
    enable: 0.35968, taste: 0.92659, corp: 0.80785, draft: 0.79978, dear_buy: 1.45504, buy_margin: -1.42544, buy_hand: 0.87199, buy_rich: 0.07748,
    buy_early: 0.36415, buy_reserve: 6.8038, buy_pressure: 2.47564, metal_fit: 0.36831, rate_cheap: 1.0, dear_play: 1.74759, net: 0.67788,
    urgent: 1.39072, density: 0.46292, density_base: 5.55936, pass_at: 0.03162, project_shy: 2.98197, lean_tag: 1.85928, lean_low: 1.66574,
    plan: 0.66677, first_deny: 0.0, deny: 0.58765, deny_other: 0.18081,
};

/// For Hellas with 4 players.
const HELLAS_4: Weights = Weights {
    length: -0.06314, discount: 0.88727, closing: 0.6497, hurry: 0.0, cash: 2.91595, vp_end: 17.50187, vp_fade: 0.82337, prod_mc: 1.65116,
    goods: 1.55464, own_tile: 2.60616, steel: 0.80649, titanium: 1.0826, idle_metal: 0.99628, plant: 1.19786, heat: 0.4284, energy_extra: 0.46424,
    energy_loss: 1.41627, card: 5.15549, card_half: 0.13443, hand_full: 0.005, keep_bonus: 3.40044, hurt: 0.37673, lead: 5.13845,
    lead_more: 4.12526, see_shield: 1.0, spare_own: 1.0, guard: 1.05395, money_last: 0.8511, adjacency: 0.69909, greenery_adj: 0.38171,
    ocean_spot: 5.73729, ocean_pays: 2.40515, milestone: 0.87411, milestone_curve: 4.01521, award_weight: 0.52785, award_edge: 0.51488,
    award_margin: 3.06423, award_hope: 0.54154, award_push: 1.3036, project_goals: 0.97582, stored_goal: 0.82035, stock_goal: 0.78588, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.46302, action_use: 0.48662, draw_use: 0.59398, animal_use: 1.62216, tag_science: 3.96951,
    tag_jovian: 0.93135, tag_earth: 2.97834, tag_plant: 3.64775, tag_microbe: 0.32259, tag_other: 1.57435, tag_power: 0.69776, see_easier: 1.0,
    saving: 1.09265, tag_wait: 1.31465, tag_trust: 0.95748, wait_trust: 0.9995, wait: 0.99075, own_plants: 0.8952, handful: 0.2156, hungry: 0.91261,
    enable: 0.35038, taste: 0.90181, corp: 0.77856, draft: 0.7219, dear_buy: 1.45233, buy_margin: -1.14213, buy_hand: 1.00547, buy_rich: 0.07807,
    buy_early: 0.37853, buy_reserve: 7.43203, buy_pressure: 2.38629, metal_fit: 0.40087, rate_cheap: 1.0, dear_play: 1.86851, net: 0.57819,
    urgent: 1.40111, density: 0.45861, density_base: 5.9045, pass_at: 0.04111, project_shy: 3.0236, lean_tag: 1.91122, lean_low: 1.76703,
    plan: 0.65888, first_deny: 1.0, deny: 0.50006, deny_other: 0.20318,
};

/// For Hellas with 5 players.
const HELLAS_5: Weights = Weights {
    length: 0.05745, discount: 0.88944, closing: 0.61986, hurry: 0.0, cash: 2.93446, vp_end: 17.65088, vp_fade: 0.83715, prod_mc: 1.61097,
    goods: 1.58686, own_tile: 2.7393, steel: 0.78492, titanium: 1.09566, idle_metal: 0.98324, plant: 1.11332, heat: 0.45537, energy_extra: 0.46628,
    energy_loss: 1.42667, card: 4.78009, card_half: 0.13857, hand_full: 0.005, keep_bonus: 3.77541, hurt: 0.36979, lead: 4.78512, lead_more: 4.1392,
    see_shield: 1.0, spare_own: 1.0, guard: 0.89487, money_last: 0.79426, adjacency: 0.72566, greenery_adj: 0.37909, ocean_spot: 5.86917,
    ocean_pays: 2.13035, milestone: 0.83394, milestone_curve: 4.51618, award_weight: 0.5203, award_edge: 0.50694, award_margin: 2.69083,
    award_hope: 0.58123, award_push: 1.35165, project_goals: 1.05381, stored_goal: 0.78881, stock_goal: 0.83152, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.58937, action_use: 0.48682, draw_use: 0.57578, animal_use: 1.55508, tag_science: 3.83193, tag_jovian: 0.8687,
    tag_earth: 2.66027, tag_plant: 3.80836, tag_microbe: 0.1843, tag_other: 1.44343, tag_power: 0.77314, see_easier: 1.0, saving: 1.05724,
    tag_wait: 1.32572, tag_trust: 0.95022, wait_trust: 0.99831, wait: 0.98918, own_plants: 0.92095, handful: 0.22913, hungry: 0.88428,
    enable: 0.33335, taste: 0.83961, corp: 0.77058, draft: 0.69483, dear_buy: 1.50536, buy_margin: -0.84947, buy_hand: 1.11228, buy_rich: 0.07966,
    buy_early: 0.38419, buy_reserve: 7.64532, buy_pressure: 2.4462, metal_fit: 0.40548, rate_cheap: 1.0, dear_play: 1.9255, net: 0.62413,
    urgent: 1.39263, density: 0.45977, density_base: 6.34125, pass_at: 0.03243, project_shy: 3.08864, lean_tag: 2.12003, lean_low: 1.72927,
    plan: 0.68447, first_deny: 0.0, deny: 0.53553, deny_other: 0.16792,
};

/// For Elysium with 2 players.
const ELYSIUM_2: Weights = Weights {
    length: -0.38047, discount: 0.85326, closing: 0.6886, hurry: 40.0, cash: 3.32255, vp_end: 15.84754, vp_fade: 0.77376, prod_mc: 2.26293,
    goods: 1.68618, own_tile: 2.81529, steel: 0.84787, titanium: 0.872, idle_metal: 0.99497, plant: 1.41944, heat: 0.36973, energy_extra: 0.31877,
    energy_loss: 1.64915, card: 7.42707, card_half: 0.10382, hand_full: 0.005, keep_bonus: 3.858, hurt: 0.74331, lead: 4.77712, lead_more: 4.15732,
    see_shield: 1.0, spare_own: 1.0, guard: 1.05266, money_last: 0.99151, adjacency: 0.63952, greenery_adj: 0.42704, ocean_spot: 7.20709,
    ocean_pays: 2.39519, milestone: 0.6649, milestone_curve: 7.26228, award_weight: 0.46738, award_edge: 0.47385, award_margin: 2.74469,
    award_hope: 0.43447, award_push: 1.56648, project_goals: 1.09659, stored_goal: 0.99263, stock_goal: 0.86216, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.15989, action_use: 0.44548, draw_use: 0.80345, animal_use: 1.10628, tag_science: 8.87085, tag_jovian: 0.68019,
    tag_earth: 3.14536, tag_plant: 3.82057, tag_microbe: 0.23287, tag_other: 1.25884, tag_power: 0.30012, see_easier: 1.0, saving: 0.96951,
    tag_wait: 0.60011, tag_trust: 0.9753, wait_trust: 0.9935, wait: 0.94186, own_plants: 0.8549, handful: 0.21609, hungry: 0.8097, enable: 0.38339,
    taste: 0.98807, corp: 0.96605, draft: 0.70939, dear_buy: 1.47445, buy_margin: 0.01165, buy_hand: 0.67768, buy_rich: 0.07276, buy_early: 0.30073,
    buy_reserve: 6.78797, buy_pressure: 2.19471, metal_fit: 0.33689, rate_cheap: 1.0, dear_play: 1.60153, net: 0.62671, urgent: 1.31044,
    density: 0.48254, density_base: 5.38122, pass_at: 0.01248, project_shy: 2.35823, lean_tag: 1.51501, lean_low: 1.00784, plan: 0.53848,
    first_deny: 1.0, deny: 0.68364, deny_other: 0.14001,
};

/// For Elysium with 2c players.
const ELYSIUM_2C: Weights = Weights {
    length: -0.55046, discount: 0.85503, closing: 0.68174, hurry: 40.0, cash: 2.83021, vp_end: 16.78005, vp_fade: 0.7928, prod_mc: 2.27389,
    goods: 1.51741, own_tile: 2.58813, steel: 0.8392, titanium: 0.88638, idle_metal: 0.99803, plant: 1.55532, heat: 0.44913, energy_extra: 0.32793,
    energy_loss: 1.28844, card: 6.06551, card_half: 0.07801, hand_full: 0.005, keep_bonus: 3.9963, hurt: 0.78134, lead: 4.55909, lead_more: 3.78898,
    see_shield: 1.0, spare_own: 1.0, guard: 1.12163, money_last: 0.80296, adjacency: 0.65404, greenery_adj: 0.43707, ocean_spot: 7.18748,
    ocean_pays: 2.92018, milestone: 0.75812, milestone_curve: 7.11603, award_weight: 0.51115, award_edge: 0.5123, award_margin: 3.01406,
    award_hope: 0.47431, award_push: 1.33415, project_goals: 1.0089, stored_goal: 1.07422, stock_goal: 1.07216, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.2547, action_use: 0.63444, draw_use: 0.74581, animal_use: 1.41852, tag_science: 4.51893, tag_jovian: 0.91455,
    tag_earth: 2.43588, tag_plant: 3.56963, tag_microbe: 0.34435, tag_other: 1.381, tag_power: 0.20623, see_easier: 1.0, saving: 1.09237,
    tag_wait: 1.17932, tag_trust: 0.94845, wait_trust: 0.99493, wait: 0.93954, own_plants: 0.93828, handful: 0.19821, hungry: 0.94161,
    enable: 0.42713, taste: 0.91, corp: 1.03671, draft: 0.60515, dear_buy: 1.58123, buy_margin: -0.66041, buy_hand: 0.86741, buy_rich: 0.06378,
    buy_early: 0.33117, buy_reserve: 7.15545, buy_pressure: 2.18641, metal_fit: 0.35722, rate_cheap: 1.0, dear_play: 1.58009, net: 0.66503,
    urgent: 1.24898, density: 0.43926, density_base: 6.25282, pass_at: 0.01251, project_shy: 3.06339, lean_tag: 2.16075, lean_low: 1.7583,
    plan: 0.77518, first_deny: 1.0, deny: 0.73162, deny_other: 0.192,
};

/// For Elysium with 3 players.
const ELYSIUM_3: Weights = Weights {
    length: -0.44016, discount: 0.86404, closing: 0.68998, hurry: 25.0, cash: 2.96895, vp_end: 15.14658, vp_fade: 0.81742, prod_mc: 1.96995,
    goods: 1.68944, own_tile: 2.65634, steel: 0.78516, titanium: 0.84593, idle_metal: 0.90069, plant: 1.43691, heat: 0.47502, energy_extra: 0.31722,
    energy_loss: 1.63144, card: 5.67915, card_half: 0.13677, hand_full: 0.005, keep_bonus: 3.98126, hurt: 0.5456, lead: 4.94174, lead_more: 4.2602,
    see_shield: 1.0, spare_own: 1.0, guard: 1.30079, money_last: 0.83656, adjacency: 0.58301, greenery_adj: 0.37964, ocean_spot: 7.65076,
    ocean_pays: 2.65192, milestone: 0.86703, milestone_curve: 5.7836, award_weight: 0.51235, award_edge: 0.57554, award_margin: 2.96786,
    award_hope: 0.50945, award_push: 1.20959, project_goals: 1.03545, stored_goal: 1.05109, stock_goal: 0.72358, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.6717, action_use: 0.5111, draw_use: 0.63206, animal_use: 1.49438, tag_science: 3.94543, tag_jovian: 0.44971,
    tag_earth: 2.85499, tag_plant: 3.62827, tag_microbe: 0.30413, tag_other: 1.29339, tag_power: 0.46552, see_easier: 1.0, saving: 1.07783,
    tag_wait: 1.30738, tag_trust: 0.95356, wait_trust: 0.99962, wait: 0.9873, own_plants: 0.91765, handful: 0.19112, hungry: 0.91904,
    enable: 0.37426, taste: 0.92189, corp: 0.78286, draft: 0.83206, dear_buy: 1.39429, buy_margin: -0.45421, buy_hand: 0.95235, buy_rich: 0.03983,
    buy_early: 0.37577, buy_reserve: 6.51083, buy_pressure: 2.27615, metal_fit: 0.34127, rate_cheap: 1.0, dear_play: 1.66721, net: 0.70489,
    urgent: 1.3305, density: 0.42772, density_base: 5.78527, pass_at: 0.05352, project_shy: 2.71536, lean_tag: 2.02517, lean_low: 1.78545,
    plan: 0.7425, first_deny: 0.0, deny: 0.63542, deny_other: 0.16086,
};

/// For Elysium with 4 players.
const ELYSIUM_4: Weights = Weights {
    length: -0.2994, discount: 0.86004, closing: 0.68058, hurry: 0.0, cash: 2.92383, vp_end: 15.22121, vp_fade: 0.83319, prod_mc: 1.83234,
    goods: 1.80279, own_tile: 2.71283, steel: 0.74729, titanium: 0.86081, idle_metal: 0.93102, plant: 1.31636, heat: 0.50339, energy_extra: 0.36852,
    energy_loss: 1.58114, card: 5.42601, card_half: 0.15957, hand_full: 0.005, keep_bonus: 3.7818, hurt: 0.43551, lead: 4.63476, lead_more: 4.18486,
    see_shield: 1.0, spare_own: 1.0, guard: 0.97934, money_last: 0.7621, adjacency: 0.62718, greenery_adj: 0.38481, ocean_spot: 8.16723,
    ocean_pays: 2.64413, milestone: 0.86098, milestone_curve: 5.49572, award_weight: 0.5476, award_edge: 0.59325, award_margin: 2.72078,
    award_hope: 0.48144, award_push: 1.20326, project_goals: 0.94403, stored_goal: 0.94051, stock_goal: 0.63597, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.71262, action_use: 0.48255, draw_use: 0.52735, animal_use: 1.24639, tag_science: 3.02905, tag_jovian: 0.59035,
    tag_earth: 2.71192, tag_plant: 3.72241, tag_microbe: 0.30767, tag_other: 1.41346, tag_power: 0.37192, see_easier: 1.0, saving: 1.08993,
    tag_wait: 1.34445, tag_trust: 0.95364, wait_trust: 0.99908, wait: 0.97532, own_plants: 0.95352, handful: 0.2134, hungry: 0.93577,
    enable: 0.35869, taste: 0.89165, corp: 0.72784, draft: 0.75615, dear_buy: 1.31536, buy_margin: 0.28553, buy_hand: 1.13835, buy_rich: 0.03228,
    buy_early: 0.35052, buy_reserve: 7.33699, buy_pressure: 2.5472, metal_fit: 0.33097, rate_cheap: 1.0, dear_play: 1.78029, net: 0.60959,
    urgent: 1.32644, density: 0.42788, density_base: 6.0359, pass_at: 0.03674, project_shy: 2.52375, lean_tag: 1.99742, lean_low: 1.85176,
    plan: 0.71387, first_deny: 1.0, deny: 0.52316, deny_other: 0.19615,
};

/// For Elysium with 5 players.
const ELYSIUM_5: Weights = Weights {
    length: -0.4409, discount: 0.84811, closing: 0.68607, hurry: 0.0, cash: 2.89173, vp_end: 15.24947, vp_fade: 0.84444, prod_mc: 1.84545,
    goods: 1.7944, own_tile: 2.70309, steel: 0.68442, titanium: 0.83872, idle_metal: 0.9184, plant: 1.26085, heat: 0.52454, energy_extra: 0.36898,
    energy_loss: 1.67559, card: 5.17154, card_half: 0.14554, hand_full: 0.005, keep_bonus: 3.58625, hurt: 0.43329, lead: 3.99753,
    lead_more: 4.12503, see_shield: 1.0, spare_own: 1.0, guard: 0.8434, money_last: 0.72574, adjacency: 0.62386, greenery_adj: 0.38456,
    ocean_spot: 8.16177, ocean_pays: 3.12814, milestone: 0.79212, milestone_curve: 5.44034, award_weight: 0.55322, award_edge: 0.63394,
    award_margin: 2.77736, award_hope: 0.48006, award_push: 1.27131, project_goals: 0.96844, stored_goal: 1.02118, stock_goal: 0.61063, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.81233, action_use: 0.47128, draw_use: 0.56044, animal_use: 1.1535, tag_science: 2.96601,
    tag_jovian: 0.56806, tag_earth: 2.65218, tag_plant: 3.79418, tag_microbe: 0.26894, tag_other: 1.45295, tag_power: 0.38881, see_easier: 1.0,
    saving: 1.02492, tag_wait: 1.36638, tag_trust: 0.94985, wait_trust: 0.9968, wait: 0.95136, own_plants: 0.90751, handful: 0.21122,
    hungry: 0.9203, enable: 0.35672, taste: 0.813, corp: 0.69517, draft: 0.73856, dear_buy: 1.3252, buy_margin: 0.73013, buy_hand: 1.30978,
    buy_rich: 0.01964, buy_early: 0.33793, buy_reserve: 7.51749, buy_pressure: 2.55149, metal_fit: 0.33846, rate_cheap: 1.0, dear_play: 1.79143,
    net: 0.64061, urgent: 1.40959, density: 0.42022, density_base: 6.22292, pass_at: 0.03253, project_shy: 2.49043, lean_tag: 2.08664,
    lean_low: 1.88028, plan: 0.72507, first_deny: 0.0, deny: 0.48476, deny_other: 0.17846,
};

/// For Utopia with 2 players.
const UTOPIA_2: Weights = Weights {
    length: -0.24279, discount: 0.86536, closing: 0.67838, hurry: 40.0, cash: 3.2888, vp_end: 16.23182, vp_fade: 0.76573, prod_mc: 2.14395,
    goods: 1.59235, own_tile: 2.91778, steel: 0.85711, titanium: 0.90836, idle_metal: 0.99174, plant: 1.26666, heat: 0.34032, energy_extra: 0.32099,
    energy_loss: 1.7424, card: 8.81538, card_half: 0.09662, hand_full: 0.005, keep_bonus: 3.76717, hurt: 0.66622, lead: 4.98999, lead_more: 4.22273,
    see_shield: 1.0, spare_own: 1.0, guard: 1.01034, money_last: 1.02158, adjacency: 0.61766, greenery_adj: 0.43785, ocean_spot: 7.20779,
    ocean_pays: 1.7505, milestone: 0.65105, milestone_curve: 6.86778, award_weight: 0.46251, award_edge: 0.46534, award_margin: 2.58784,
    award_hope: 0.46483, award_push: 1.71815, project_goals: 1.03956, stored_goal: 0.9278, stock_goal: 0.99454, finish: 1.0, grow_fed: 0.0,
    grow_whole: 0.0, tile_pays: 1.30029, action_use: 0.41497, draw_use: 0.89292, animal_use: 1.12962, tag_science: 9.98007, tag_jovian: 0.7746,
    tag_earth: 3.4378, tag_plant: 3.5477, tag_microbe: 0.27064, tag_other: 1.30857, tag_power: 0.31655, see_easier: 1.0, saving: 1.03135,
    tag_wait: 0.53741, tag_trust: 0.97458, wait_trust: 0.99984, wait: 0.97412, own_plants: 0.88, handful: 0.20794, hungry: 0.78251, enable: 0.39627,
    taste: 1.00018, corp: 1.03629, draft: 0.67761, dear_buy: 1.51951, buy_margin: -0.40362, buy_hand: 0.60948, buy_rich: 0.0967, buy_early: 0.29854,
    buy_reserve: 6.50863, buy_pressure: 2.32372, metal_fit: 0.32496, rate_cheap: 1.0, dear_play: 1.58583, net: 0.64748, urgent: 1.29238,
    density: 0.50257, density_base: 5.51467, pass_at: 0.00203, project_shy: 2.38183, lean_tag: 1.21789, lean_low: 0.9496, plan: 0.43906,
    first_deny: 1.0, deny: 0.71027, deny_other: 0.14911,
};

/// For Utopia with 2c players.
const UTOPIA_2C: Weights = Weights {
    length: -0.27576, discount: 0.86056, closing: 0.75868, hurry: 40.0, cash: 2.72504, vp_end: 17.18024, vp_fade: 0.76369, prod_mc: 2.20205,
    goods: 1.38615, own_tile: 2.80809, steel: 0.90272, titanium: 0.93262, idle_metal: 0.9978, plant: 1.24155, heat: 0.3715, energy_extra: 0.36282,
    energy_loss: 1.51469, card: 7.40933, card_half: 0.07136, hand_full: 0.005, keep_bonus: 3.52843, hurt: 0.68649, lead: 4.67037,
    lead_more: 3.92535, see_shield: 1.0, spare_own: 1.0, guard: 1.07008, money_last: 0.86185, adjacency: 0.61891, greenery_adj: 0.46908,
    ocean_spot: 6.35427, ocean_pays: 2.22636, milestone: 0.72143, milestone_curve: 6.80712, award_weight: 0.48382, award_edge: 0.45162,
    award_margin: 2.61257, award_hope: 0.51638, award_push: 1.67667, project_goals: 1.0294, stored_goal: 1.05295, stock_goal: 0.98816, finish: 1.0,
    grow_fed: 0.0, grow_whole: 0.0, tile_pays: 1.34525, action_use: 0.57309, draw_use: 0.8307, animal_use: 1.48553, tag_science: 7.18688,
    tag_jovian: 0.74681, tag_earth: 2.79437, tag_plant: 3.46857, tag_microbe: 0.20486, tag_other: 1.46037, tag_power: 0.19285, see_easier: 1.0,
    saving: 1.05004, tag_wait: 0.94829, tag_trust: 0.9587, wait_trust: 0.99656, wait: 0.95549, own_plants: 0.90073, handful: 0.18808,
    hungry: 0.91247, enable: 0.39824, taste: 0.91404, corp: 1.05189, draft: 0.67446, dear_buy: 1.53783, buy_margin: -0.73501, buy_hand: 0.65238,
    buy_rich: 0.10267, buy_early: 0.34093, buy_reserve: 7.2744, buy_pressure: 2.06261, metal_fit: 0.37127, rate_cheap: 1.0, dear_play: 1.54194,
    net: 0.68118, urgent: 1.19294, density: 0.44321, density_base: 5.74221, pass_at: 0.00594, project_shy: 2.96252, lean_tag: 1.63015,
    lean_low: 1.38412, plan: 0.6241, first_deny: 1.0, deny: 0.71791, deny_other: 0.19537,
};

/// For Utopia with 3 players.
const UTOPIA_3: Weights = Weights {
    length: 0.01986, discount: 0.87923, closing: 0.70795, hurry: 25.0, cash: 2.94698, vp_end: 16.61088, vp_fade: 0.79042, prod_mc: 1.86984,
    goods: 1.47912, own_tile: 2.85144, steel: 0.90945, titanium: 0.93253, idle_metal: 0.97247, plant: 1.18147, heat: 0.42268, energy_extra: 0.35063,
    energy_loss: 1.72651, card: 7.35721, card_half: 0.11922, hand_full: 0.005, keep_bonus: 3.78386, hurt: 0.48334, lead: 5.10269, lead_more: 3.9969,
    see_shield: 1.0, spare_own: 1.0, guard: 1.2767, money_last: 0.92707, adjacency: 0.58071, greenery_adj: 0.4335, ocean_spot: 6.50318,
    ocean_pays: 2.32436, milestone: 0.77352, milestone_curve: 5.32401, award_weight: 0.48767, award_edge: 0.50951, award_margin: 2.92524,
    award_hope: 0.53683, award_push: 1.45507, project_goals: 1.10087, stored_goal: 0.97768, stock_goal: 0.85608, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.42419, action_use: 0.4842, draw_use: 0.69344, animal_use: 1.41708, tag_science: 6.06543, tag_jovian: 0.47959,
    tag_earth: 3.27126, tag_plant: 3.34316, tag_microbe: 0.22131, tag_other: 1.39639, tag_power: 0.57538, see_easier: 1.0, saving: 1.07538,
    tag_wait: 1.06547, tag_trust: 0.95372, wait_trust: 0.99974, wait: 0.98628, own_plants: 0.92499, handful: 0.19576, hungry: 0.86423,
    enable: 0.3972, taste: 0.85823, corp: 0.81468, draft: 0.68618, dear_buy: 1.45346, buy_margin: -0.92753, buy_hand: 0.71475, buy_rich: 0.07236,
    buy_early: 0.37307, buy_reserve: 6.52938, buy_pressure: 2.32822, metal_fit: 0.3416, rate_cheap: 1.0, dear_play: 1.62244, net: 0.69341,
    urgent: 1.36459, density: 0.44034, density_base: 5.88631, pass_at: 0.04133, project_shy: 2.93482, lean_tag: 1.25777, lean_low: 1.45639,
    plan: 0.66776, first_deny: 0.0, deny: 0.64101, deny_other: 0.16049,
};

/// For Utopia with 4 players.
const UTOPIA_4: Weights = Weights {
    length: 0.15212, discount: 0.88012, closing: 0.69612, hurry: 0.0, cash: 2.8373, vp_end: 17.36946, vp_fade: 0.80554, prod_mc: 1.77705,
    goods: 1.43113, own_tile: 3.19244, steel: 0.90563, titanium: 0.94326, idle_metal: 0.99921, plant: 1.0963, heat: 0.44262, energy_extra: 0.38679,
    energy_loss: 1.6916, card: 7.17159, card_half: 0.1214, hand_full: 0.005, keep_bonus: 3.38614, hurt: 0.372, lead: 4.71779, lead_more: 4.1565,
    see_shield: 1.0, spare_own: 1.0, guard: 0.97338, money_last: 0.81483, adjacency: 0.70624, greenery_adj: 0.37101, ocean_spot: 6.36148,
    ocean_pays: 2.05864, milestone: 0.80554, milestone_curve: 5.02385, award_weight: 0.53568, award_edge: 0.48847, award_margin: 2.70919,
    award_hope: 0.59762, award_push: 1.64212, project_goals: 0.98542, stored_goal: 0.91427, stock_goal: 0.81122, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.64379, action_use: 0.48408, draw_use: 0.61115, animal_use: 1.37091, tag_science: 4.94945, tag_jovian: 0.55351,
    tag_earth: 3.12605, tag_plant: 3.30336, tag_microbe: 0.24201, tag_other: 1.40589, tag_power: 0.44401, see_easier: 1.0, saving: 1.09052,
    tag_wait: 1.1875, tag_trust: 0.95807, wait_trust: 1.0, wait: 0.99884, own_plants: 0.94525, handful: 0.22104, hungry: 0.87542, enable: 0.37629,
    taste: 0.75916, corp: 0.76363, draft: 0.55609, dear_buy: 1.43845, buy_margin: -0.54632, buy_hand: 0.82812, buy_rich: 0.08365,
    buy_early: 0.38502, buy_reserve: 7.63171, buy_pressure: 2.36281, metal_fit: 0.34812, rate_cheap: 1.0, dear_play: 1.67807, net: 0.61034,
    urgent: 1.36094, density: 0.41678, density_base: 6.39005, pass_at: 0.03937, project_shy: 2.81479, lean_tag: 1.49503, lean_low: 1.40584,
    plan: 0.66085, first_deny: 1.0, deny: 0.62954, deny_other: 0.17945,
};

/// For Utopia with 5 players.
const UTOPIA_5: Weights = Weights {
    length: 0.19445, discount: 0.87851, closing: 0.69301, hurry: 0.0, cash: 2.81893, vp_end: 18.14027, vp_fade: 0.8159, prod_mc: 1.73235,
    goods: 1.45248, own_tile: 3.20158, steel: 0.89032, titanium: 0.95625, idle_metal: 0.99939, plant: 1.02199, heat: 0.45185, energy_extra: 0.43375,
    energy_loss: 1.7741, card: 6.94614, card_half: 0.13116, hand_full: 0.005, keep_bonus: 3.3339, hurt: 0.40333, lead: 4.38712, lead_more: 4.33772,
    see_shield: 1.0, spare_own: 1.0, guard: 0.89837, money_last: 0.81594, adjacency: 0.73156, greenery_adj: 0.40165, ocean_spot: 6.32602,
    ocean_pays: 2.05491, milestone: 0.83914, milestone_curve: 5.06368, award_weight: 0.52071, award_edge: 0.47478, award_margin: 2.2928,
    award_hope: 0.61914, award_push: 1.68, project_goals: 1.03263, stored_goal: 0.95126, stock_goal: 0.71197, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.78824, action_use: 0.50932, draw_use: 0.60955, animal_use: 1.29645, tag_science: 4.45834, tag_jovian: 0.60638,
    tag_earth: 3.34547, tag_plant: 3.47231, tag_microbe: 0.17223, tag_other: 1.42342, tag_power: 0.38997, see_easier: 1.0, saving: 1.10902,
    tag_wait: 1.26322, tag_trust: 0.95314, wait_trust: 0.99959, wait: 0.9899, own_plants: 0.94965, handful: 0.23333, hungry: 0.9071,
    enable: 0.35268, taste: 0.7517, corp: 0.73325, draft: 0.57244, dear_buy: 1.47764, buy_margin: -0.5692, buy_hand: 0.93328, buy_rich: 0.06817,
    buy_early: 0.35266, buy_reserve: 7.65465, buy_pressure: 2.2822, metal_fit: 0.38123, rate_cheap: 1.0, dear_play: 1.63124, net: 0.58692,
    urgent: 1.32504, density: 0.41466, density_base: 6.12045, pass_at: 0.04632, project_shy: 2.79124, lean_tag: 1.66747, lean_low: 1.59475,
    plan: 0.65831, first_deny: 0.0, deny: 0.61139, deny_other: 0.21445,
};

/// For Vastitas with 2 players.
const VASTITAS_2: Weights = Weights {
    length: -0.6179, discount: 0.86382, closing: 0.6708, hurry: 40.0, cash: 3.4388, vp_end: 14.41185, vp_fade: 0.78563, prod_mc: 2.02963,
    goods: 1.7487, own_tile: 2.90989, steel: 0.84116, titanium: 1.02608, idle_metal: 0.9977, plant: 1.39155, heat: 0.37597, energy_extra: 0.32143,
    energy_loss: 1.91107, card: 7.70775, card_half: 0.09259, hand_full: 0.005, keep_bonus: 3.80788, hurt: 0.73069, lead: 5.54176,
    lead_more: 4.46749, see_shield: 1.0, spare_own: 1.0, guard: 1.04809, money_last: 0.97178, adjacency: 0.61841, greenery_adj: 0.4104,
    ocean_spot: 8.44007, ocean_pays: 1.68181, milestone: 0.62593, milestone_curve: 6.38197, award_weight: 0.47193, award_edge: 0.45732,
    award_margin: 2.73286, award_hope: 0.45688, award_push: 1.5377, project_goals: 1.00792, stored_goal: 0.99424, stock_goal: 0.92357, finish: 1.0,
    grow_fed: 0.0, grow_whole: 0.0, tile_pays: 1.28306, action_use: 0.41734, draw_use: 0.80737, animal_use: 1.04107, tag_science: 7.92999,
    tag_jovian: 0.92831, tag_earth: 3.19342, tag_plant: 3.81213, tag_microbe: 0.28246, tag_other: 1.28229, tag_power: 0.29049, see_easier: 1.0,
    saving: 1.0152, tag_wait: 0.56427, tag_trust: 0.96555, wait_trust: 0.99487, wait: 0.95012, own_plants: 0.88444, handful: 0.21064,
    hungry: 0.77423, enable: 0.39106, taste: 0.98829, corp: 0.98632, draft: 0.70926, dear_buy: 1.39678, buy_margin: -0.16535, buy_hand: 0.68248,
    buy_rich: 0.07289, buy_early: 0.27882, buy_reserve: 6.35219, buy_pressure: 2.21211, metal_fit: 0.33458, rate_cheap: 1.0, dear_play: 1.60588,
    net: 0.57792, urgent: 1.21138, density: 0.49372, density_base: 5.49837, pass_at: 0.00765, project_shy: 2.35934, lean_tag: 1.38609,
    lean_low: 0.90712, plan: 0.48565, first_deny: 1.0, deny: 0.70327, deny_other: 0.12274,
};

/// For Vastitas with 2c players.
const VASTITAS_2C: Weights = Weights {
    length: -0.70916, discount: 0.87339, closing: 0.71514, hurry: 40.0, cash: 2.87631, vp_end: 14.94664, vp_fade: 0.8113, prod_mc: 1.95323,
    goods: 1.47912, own_tile: 2.51292, steel: 0.79727, titanium: 1.07606, idle_metal: 0.99265, plant: 1.526, heat: 0.4425, energy_extra: 0.31944,
    energy_loss: 1.59393, card: 6.26875, card_half: 0.07801, hand_full: 0.005, keep_bonus: 3.59976, hurt: 0.76437, lead: 4.55598,
    lead_more: 3.96609, see_shield: 1.0, spare_own: 1.0, guard: 1.10931, money_last: 0.82826, adjacency: 0.61974, greenery_adj: 0.43429,
    ocean_spot: 8.96261, ocean_pays: 2.37244, milestone: 0.66937, milestone_curve: 6.1119, award_weight: 0.45849, award_edge: 0.49199,
    award_margin: 2.71545, award_hope: 0.48552, award_push: 1.35556, project_goals: 0.99633, stored_goal: 1.02345, stock_goal: 1.01394, finish: 1.0,
    grow_fed: 0.0, grow_whole: 0.0, tile_pays: 1.25613, action_use: 0.61549, draw_use: 0.70076, animal_use: 1.33189, tag_science: 3.65503,
    tag_jovian: 0.97883, tag_earth: 2.61729, tag_plant: 3.90563, tag_microbe: 0.26799, tag_other: 1.52441, tag_power: 0.07475, see_easier: 1.0,
    saving: 0.99761, tag_wait: 1.20143, tag_trust: 0.94952, wait_trust: 0.99681, wait: 0.944, own_plants: 0.90346, handful: 0.21659,
    hungry: 0.92239, enable: 0.40732, taste: 0.89118, corp: 0.98354, draft: 0.56157, dear_buy: 1.47534, buy_margin: -0.62343, buy_hand: 0.81222,
    buy_rich: 0.06614, buy_early: 0.32811, buy_reserve: 6.95313, buy_pressure: 2.17754, metal_fit: 0.34067, rate_cheap: 1.0, dear_play: 1.61311,
    net: 0.66488, urgent: 1.28711, density: 0.43865, density_base: 5.97565, pass_at: 0.00435, project_shy: 3.19194, lean_tag: 2.02181,
    lean_low: 1.75173, plan: 0.73127, first_deny: 1.0, deny: 0.76155, deny_other: 0.18739,
};

/// For Vastitas with 3 players.
const VASTITAS_3: Weights = Weights {
    length: -0.53955, discount: 0.88287, closing: 0.72295, hurry: 25.0, cash: 3.14756, vp_end: 14.21719, vp_fade: 0.84197, prod_mc: 1.6793,
    goods: 1.6711, own_tile: 2.72992, steel: 0.77639, titanium: 1.10463, idle_metal: 0.91537, plant: 1.39337, heat: 0.46903, energy_extra: 0.33589,
    energy_loss: 2.04076, card: 6.05016, card_half: 0.12852, hand_full: 0.005, keep_bonus: 3.75622, hurt: 0.54275, lead: 4.29351,
    lead_more: 4.30363, see_shield: 1.0, spare_own: 1.0, guard: 1.38396, money_last: 0.88451, adjacency: 0.57152, greenery_adj: 0.39139,
    ocean_spot: 9.28563, ocean_pays: 2.23188, milestone: 0.73935, milestone_curve: 4.72576, award_weight: 0.46591, award_edge: 0.51934,
    award_margin: 2.99816, award_hope: 0.49398, award_push: 1.23066, project_goals: 1.14474, stored_goal: 1.07845, stock_goal: 0.8621, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.55383, action_use: 0.49712, draw_use: 0.61646, animal_use: 1.45724, tag_science: 3.53689,
    tag_jovian: 0.72815, tag_earth: 2.90191, tag_plant: 3.9294, tag_microbe: 0.28756, tag_other: 1.39591, tag_power: 0.27353, see_easier: 1.0,
    saving: 1.03529, tag_wait: 1.23766, tag_trust: 0.95042, wait_trust: 0.99976, wait: 0.9867, own_plants: 0.92564, handful: 0.16124,
    hungry: 0.91087, enable: 0.37837, taste: 0.94078, corp: 0.7679, draft: 0.72902, dear_buy: 1.40703, buy_margin: -0.69761, buy_hand: 0.94216,
    buy_rich: 0.05172, buy_early: 0.36434, buy_reserve: 6.53437, buy_pressure: 2.32151, metal_fit: 0.33458, rate_cheap: 1.0, dear_play: 1.75693,
    net: 0.68668, urgent: 1.38613, density: 0.43378, density_base: 5.7716, pass_at: 0.00955, project_shy: 2.72738, lean_tag: 1.93521,
    lean_low: 1.78842, plan: 0.62207, first_deny: 0.0, deny: 0.61586, deny_other: 0.13586,
};

/// For Vastitas with 4 players.
const VASTITAS_4: Weights = Weights {
    length: -0.28313, discount: 0.88145, closing: 0.72795, hurry: 0.0, cash: 3.01049, vp_end: 14.57666, vp_fade: 0.85134, prod_mc: 1.60263,
    goods: 1.75935, own_tile: 2.87741, steel: 0.72207, titanium: 1.09346, idle_metal: 0.96538, plant: 1.25213, heat: 0.45124, energy_extra: 0.37345,
    energy_loss: 2.00537, card: 5.67305, card_half: 0.14846, hand_full: 0.005, keep_bonus: 3.86674, hurt: 0.43037, lead: 4.73292,
    lead_more: 4.45501, see_shield: 1.0, spare_own: 1.0, guard: 1.07409, money_last: 0.73831, adjacency: 0.62826, greenery_adj: 0.37801,
    ocean_spot: 8.98867, ocean_pays: 2.09939, milestone: 0.81443, milestone_curve: 3.902, award_weight: 0.47548, award_edge: 0.52253,
    award_margin: 2.61407, award_hope: 0.50169, award_push: 1.28142, project_goals: 1.01694, stored_goal: 1.02282, stock_goal: 0.8559, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.75559, action_use: 0.46942, draw_use: 0.56062, animal_use: 1.34102, tag_science: 2.92314,
    tag_jovian: 0.71415, tag_earth: 3.01977, tag_plant: 3.97959, tag_microbe: 0.21792, tag_other: 1.41883, tag_power: 0.22336, see_easier: 1.0,
    saving: 1.05215, tag_wait: 1.35089, tag_trust: 0.9529, wait_trust: 0.9993, wait: 0.97244, own_plants: 0.92802, handful: 0.21573,
    hungry: 0.91294, enable: 0.34827, taste: 0.87382, corp: 0.66141, draft: 0.63901, dear_buy: 1.36016, buy_margin: -0.10015, buy_hand: 1.03112,
    buy_rich: 0.0621, buy_early: 0.35466, buy_reserve: 7.229, buy_pressure: 2.44781, metal_fit: 0.34644, rate_cheap: 1.0, dear_play: 1.8892,
    net: 0.59997, urgent: 1.39222, density: 0.44281, density_base: 5.96861, pass_at: 0.03138, project_shy: 2.73608, lean_tag: 2.00716,
    lean_low: 1.87219, plan: 0.6504, first_deny: 1.0, deny: 0.65802, deny_other: 0.20924,
};

/// For Vastitas with 5 players.
const VASTITAS_5: Weights = Weights {
    length: -0.20446, discount: 0.86526, closing: 0.65119, hurry: 0.0, cash: 2.99329, vp_end: 15.5342, vp_fade: 0.85215, prod_mc: 1.63531,
    goods: 1.77322, own_tile: 2.77906, steel: 0.68646, titanium: 1.10299, idle_metal: 0.97266, plant: 1.18177, heat: 0.47717, energy_extra: 0.38256,
    energy_loss: 2.00559, card: 5.53757, card_half: 0.15713, hand_full: 0.005, keep_bonus: 3.50677, hurt: 0.42796, lead: 4.32647,
    lead_more: 3.72916, see_shield: 1.0, spare_own: 1.0, guard: 0.88942, money_last: 0.73195, adjacency: 0.70366, greenery_adj: 0.36238,
    ocean_spot: 9.58095, ocean_pays: 1.93498, milestone: 0.8033, milestone_curve: 3.76337, award_weight: 0.49189, award_edge: 0.49441,
    award_margin: 2.47521, award_hope: 0.53377, award_push: 1.37286, project_goals: 0.97517, stored_goal: 1.01256, stock_goal: 0.77878, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.99676, action_use: 0.5018, draw_use: 0.53598, animal_use: 1.17284, tag_science: 2.63695,
    tag_jovian: 0.88536, tag_earth: 3.09306, tag_plant: 3.94909, tag_microbe: 0.1984, tag_other: 1.3548, tag_power: 0.33099, see_easier: 1.0,
    saving: 1.01828, tag_wait: 1.3342, tag_trust: 0.95153, wait_trust: 0.99831, wait: 0.96232, own_plants: 0.93633, handful: 0.21249,
    hungry: 0.94894, enable: 0.34594, taste: 0.80748, corp: 0.74048, draft: 0.59258, dear_buy: 1.38901, buy_margin: -0.07396, buy_hand: 1.19238,
    buy_rich: 0.05317, buy_early: 0.34974, buy_reserve: 7.30404, buy_pressure: 2.42932, metal_fit: 0.33597, rate_cheap: 1.0, dear_play: 1.93712,
    net: 0.6488, urgent: 1.35143, density: 0.4338, density_base: 6.08858, pass_at: 0.02768, project_shy: 2.79363, lean_tag: 2.22402,
    lean_low: 1.73639, plan: 0.62826, first_deny: 0.0, deny: 0.51757, deny_other: 0.15508,
};

/// For Cimmeria with 2 players.
const CIMMERIA_2: Weights = Weights {
    length: -0.04432, discount: 0.8703, closing: 0.67232, hurry: 40.0, cash: 3.20648, vp_end: 15.6399, vp_fade: 0.773, prod_mc: 2.02943,
    goods: 1.63934, own_tile: 2.83646, steel: 0.78445, titanium: 0.90219, idle_metal: 0.99866, plant: 1.37101, heat: 0.34151, energy_extra: 0.35802,
    energy_loss: 1.39988, card: 7.94387, card_half: 0.07826, hand_full: 0.005, keep_bonus: 3.88968, hurt: 0.69779, lead: 4.96656,
    lead_more: 4.47804, see_shield: 1.0, spare_own: 1.0, guard: 1.0584, money_last: 1.01622, adjacency: 0.68885, greenery_adj: 0.41651,
    ocean_spot: 5.95796, ocean_pays: 2.33952, milestone: 0.69129, milestone_curve: 6.84487, award_weight: 0.4968, award_edge: 0.47493,
    award_margin: 3.00741, award_hope: 0.46677, award_push: 1.66124, project_goals: 0.96405, stored_goal: 1.06439, stock_goal: 0.8527, finish: 1.0,
    grow_fed: 0.0, grow_whole: 0.0, tile_pays: 1.2906, action_use: 0.40588, draw_use: 0.90464, animal_use: 1.28875, tag_science: 9.75825,
    tag_jovian: 0.6031, tag_earth: 3.2284, tag_plant: 3.44132, tag_microbe: 0.26499, tag_other: 1.25271, tag_power: 0.50029, see_easier: 1.0,
    saving: 1.02977, tag_wait: 0.48455, tag_trust: 0.97611, wait_trust: 0.99971, wait: 0.97058, own_plants: 0.85994, handful: 0.21099,
    hungry: 0.78831, enable: 0.37931, taste: 0.97973, corp: 0.95011, draft: 0.72313, dear_buy: 1.46064, buy_margin: -0.4839, buy_hand: 0.62344,
    buy_rich: 0.10239, buy_early: 0.26751, buy_reserve: 6.7712, buy_pressure: 2.30243, metal_fit: 0.3456, rate_cheap: 1.0, dear_play: 1.66791,
    net: 0.62264, urgent: 1.19553, density: 0.50083, density_base: 5.32533, pass_at: 0.01489, project_shy: 2.48709, lean_tag: 1.47259,
    lean_low: 1.00509, plan: 0.53983, first_deny: 1.0, deny: 0.60547, deny_other: 0.1246,
};

/// For Cimmeria with 2c players.
const CIMMERIA_2C: Weights = Weights {
    length: -0.04911, discount: 0.86896, closing: 0.68939, hurry: 40.0, cash: 2.64286, vp_end: 16.30933, vp_fade: 0.78252, prod_mc: 1.98971,
    goods: 1.31182, own_tile: 2.53833, steel: 0.80523, titanium: 0.95247, idle_metal: 0.99752, plant: 1.44866, heat: 0.41743, energy_extra: 0.37175,
    energy_loss: 1.13075, card: 6.20148, card_half: 0.07249, hand_full: 0.005, keep_bonus: 3.51862, hurt: 0.69572, lead: 4.53208,
    lead_more: 3.94989, see_shield: 1.0, spare_own: 1.0, guard: 1.15251, money_last: 0.80159, adjacency: 0.73716, greenery_adj: 0.46231,
    ocean_spot: 4.9187, ocean_pays: 2.90218, milestone: 0.68233, milestone_curve: 6.72974, award_weight: 0.49153, award_edge: 0.49275,
    award_margin: 3.0753, award_hope: 0.51032, award_push: 1.54489, project_goals: 1.01977, stored_goal: 1.03774, stock_goal: 1.08224, finish: 1.0,
    grow_fed: 0.0, grow_whole: 0.0, tile_pays: 1.38888, action_use: 0.56803, draw_use: 0.86475, animal_use: 1.71059, tag_science: 6.36368,
    tag_jovian: 1.02065, tag_earth: 2.66646, tag_plant: 3.4134, tag_microbe: 0.20755, tag_other: 1.53189, tag_power: 0.35994, see_easier: 1.0,
    saving: 1.08489, tag_wait: 0.98592, tag_trust: 0.95653, wait_trust: 0.99987, wait: 0.95381, own_plants: 0.91287, handful: 0.20498,
    hungry: 0.88708, enable: 0.41539, taste: 0.89814, corp: 0.98338, draft: 0.734, dear_buy: 1.47949, buy_margin: -1.03011, buy_hand: 0.69806,
    buy_rich: 0.09681, buy_early: 0.34291, buy_reserve: 7.27603, buy_pressure: 2.11888, metal_fit: 0.36739, rate_cheap: 1.0, dear_play: 1.6498,
    net: 0.63929, urgent: 1.22615, density: 0.45114, density_base: 5.89164, pass_at: 0.01436, project_shy: 3.09474, lean_tag: 1.97373,
    lean_low: 1.62521, plan: 0.71698, first_deny: 1.0, deny: 0.67581, deny_other: 0.20339,
};

/// For Cimmeria with 3 players.
const CIMMERIA_3: Weights = Weights {
    length: 0.16817, discount: 0.87852, closing: 0.71324, hurry: 25.0, cash: 2.77389, vp_end: 15.75728, vp_fade: 0.79491, prod_mc: 1.75031,
    goods: 1.39617, own_tile: 2.75083, steel: 0.84709, titanium: 0.90416, idle_metal: 0.99765, plant: 1.36309, heat: 0.43116, energy_extra: 0.38845,
    energy_loss: 1.33268, card: 6.19357, card_half: 0.1185, hand_full: 0.005, keep_bonus: 3.58187, hurt: 0.47141, lead: 4.53598, lead_more: 4.11619,
    see_shield: 1.0, spare_own: 1.0, guard: 1.29476, money_last: 0.88648, adjacency: 0.6937, greenery_adj: 0.39379, ocean_spot: 4.94925,
    ocean_pays: 2.92238, milestone: 0.82609, milestone_curve: 5.64518, award_weight: 0.56457, award_edge: 0.54708, award_margin: 3.31229,
    award_hope: 0.58429, award_push: 1.21954, project_goals: 1.02492, stored_goal: 0.99846, stock_goal: 0.7924, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.54268, action_use: 0.48527, draw_use: 0.75453, animal_use: 1.92593, tag_science: 5.32213, tag_jovian: 0.5472,
    tag_earth: 2.92443, tag_plant: 3.44292, tag_microbe: 0.17593, tag_other: 1.41164, tag_power: 0.65043, see_easier: 1.0, saving: 1.1274,
    tag_wait: 1.03312, tag_trust: 0.95541, wait_trust: 0.99955, wait: 0.97788, own_plants: 0.93795, handful: 0.18655, hungry: 0.88532,
    enable: 0.3899, taste: 0.83625, corp: 0.72898, draft: 0.74786, dear_buy: 1.34531, buy_margin: -1.13329, buy_hand: 0.78635, buy_rich: 0.07354,
    buy_early: 0.3611, buy_reserve: 6.65636, buy_pressure: 2.2541, metal_fit: 0.36541, rate_cheap: 1.0, dear_play: 1.68595, net: 0.64206,
    urgent: 1.30037, density: 0.43321, density_base: 5.73993, pass_at: 0.0345, project_shy: 2.84398, lean_tag: 1.60518, lean_low: 1.58585,
    plan: 0.77448, first_deny: 0.0, deny: 0.62296, deny_other: 0.17529,
};

/// For Cimmeria with 4 players.
const CIMMERIA_4: Weights = Weights {
    length: 0.1925, discount: 0.88232, closing: 0.64516, hurry: 0.0, cash: 2.74824, vp_end: 17.03162, vp_fade: 0.82618, prod_mc: 1.59564,
    goods: 1.422, own_tile: 2.64424, steel: 0.78233, titanium: 0.9254, idle_metal: 0.988, plant: 1.22339, heat: 0.44758, energy_extra: 0.42923,
    energy_loss: 1.33158, card: 4.80444, card_half: 0.12879, hand_full: 0.005, keep_bonus: 3.90962, hurt: 0.38142, lead: 4.3635, lead_more: 3.9692,
    see_shield: 1.0, spare_own: 1.0, guard: 1.02236, money_last: 0.80744, adjacency: 0.78532, greenery_adj: 0.35103, ocean_spot: 5.28789,
    ocean_pays: 3.18649, milestone: 0.80865, milestone_curve: 4.76073, award_weight: 0.58804, award_edge: 0.59588, award_margin: 3.13096,
    award_hope: 0.57365, award_push: 1.261, project_goals: 0.99196, stored_goal: 0.96907, stock_goal: 0.85104, finish: 2.0, grow_fed: 0.7,
    grow_whole: 1.0, tile_pays: 1.62749, action_use: 0.4898, draw_use: 0.62625, animal_use: 1.79855, tag_science: 3.96463, tag_jovian: 0.59098,
    tag_earth: 2.96697, tag_plant: 3.72338, tag_microbe: 0.21184, tag_other: 1.43509, tag_power: 0.64855, see_easier: 1.0, saving: 1.08101,
    tag_wait: 1.20354, tag_trust: 0.9504, wait_trust: 0.99998, wait: 0.9967, own_plants: 0.93749, handful: 0.24183, hungry: 0.94025,
    enable: 0.38185, taste: 0.85748, corp: 0.68945, draft: 0.66533, dear_buy: 1.35199, buy_margin: -0.79568, buy_hand: 0.91754, buy_rich: 0.06412,
    buy_early: 0.3775, buy_reserve: 7.3031, buy_pressure: 2.31371, metal_fit: 0.37664, rate_cheap: 1.0, dear_play: 1.74264, net: 0.60676,
    urgent: 1.33218, density: 0.43133, density_base: 6.08055, pass_at: 0.03372, project_shy: 2.87836, lean_tag: 1.8028, lean_low: 1.82216,
    plan: 0.8109, first_deny: 1.0, deny: 0.56342, deny_other: 0.19263,
};

/// For Cimmeria with 5 players.
const CIMMERIA_5: Weights = Weights {
    length: 0.24961, discount: 0.87305, closing: 0.63694, hurry: 0.0, cash: 2.68189, vp_end: 17.81901, vp_fade: 0.8284, prod_mc: 1.56139,
    goods: 1.44205, own_tile: 2.76994, steel: 0.75085, titanium: 0.88519, idle_metal: 0.99799, plant: 1.19136, heat: 0.48071, energy_extra: 0.43289,
    energy_loss: 1.47062, card: 4.38807, card_half: 0.13881, hand_full: 0.005, keep_bonus: 3.65672, hurt: 0.38619, lead: 4.77718,
    lead_more: 4.17267, see_shield: 1.0, spare_own: 1.0, guard: 0.8919, money_last: 0.79947, adjacency: 0.79192, greenery_adj: 0.37428,
    ocean_spot: 5.45813, ocean_pays: 3.29532, milestone: 0.76608, milestone_curve: 4.46177, award_weight: 0.62188, award_edge: 0.57311,
    award_margin: 3.16193, award_hope: 0.57407, award_push: 1.30093, project_goals: 0.97475, stored_goal: 1.02768, stock_goal: 0.81587, finish: 2.0,
    grow_fed: 0.7, grow_whole: 1.0, tile_pays: 1.69246, action_use: 0.5158, draw_use: 0.55749, animal_use: 1.80775, tag_science: 3.49708,
    tag_jovian: 0.95978, tag_earth: 2.8941, tag_plant: 3.5619, tag_microbe: 0.16327, tag_other: 1.43272, tag_power: 0.70095, see_easier: 1.0,
    saving: 1.04306, tag_wait: 1.32935, tag_trust: 0.96203, wait_trust: 1.0, wait: 0.97905, own_plants: 0.92427, handful: 0.22578, hungry: 0.85476,
    enable: 0.3908, taste: 0.85329, corp: 0.75344, draft: 0.6857, dear_buy: 1.37164, buy_margin: -0.5504, buy_hand: 1.06685, buy_rich: 0.05742,
    buy_early: 0.3681, buy_reserve: 7.71229, buy_pressure: 2.50401, metal_fit: 0.37678, rate_cheap: 1.0, dear_play: 1.65254, net: 0.63771,
    urgent: 1.41265, density: 0.43724, density_base: 6.29494, pass_at: 0.0339, project_shy: 2.80348, lean_tag: 2.0919, lean_low: 1.79342,
    plan: 0.8452, first_deny: 0.0, deny: 0.53405, deny_other: 0.182,
};
