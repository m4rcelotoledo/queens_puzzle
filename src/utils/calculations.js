const MONDAY_DAY_OF_WEEK = 1;
const DAYS_IN_WEEK = 7;

/**
 * Format a Date as an ISO date key (YYYY-MM-DD) using local calendar fields.
 * @param {Date} date - Date to format
 * @returns {string} Date key
 */
const toDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** A day counts for the ranking when at least one player has a time. */
const isPlayedDay = (dayScore) =>
  Boolean(dayScore?.results?.some((r) => r.totalTime > 0));

/**
 * Date keys used by the daily tie-break for a given day: the days of the same
 * week (Monday to Sunday) before it. On Monday, when the week has no history
 * yet, the whole previous week (Monday to Sunday) is used.
 * @param {string} dateKey - Day of the tie (YYYY-MM-DD)
 * @returns {string[]} Date keys in chronological order (empty if invalid)
 */
export const getTiebreakWindow = (dateKey) => {
  if (typeof dateKey !== "string") return [];
  const day = new Date(dateKey + "T12:00:00");
  if (Number.isNaN(day.getTime())) return [];

  const dayOfWeek = day.getDay();
  const start = new Date(day);
  let length;
  if (dayOfWeek === MONDAY_DAY_OF_WEEK) {
    start.setDate(day.getDate() - DAYS_IN_WEEK);
    length = DAYS_IN_WEEK;
  } else {
    // Days already played this week: Tuesday = 1 ... Sunday = 6
    length = (dayOfWeek + DAYS_IN_WEEK - MONDAY_DAY_OF_WEEK) % DAYS_IN_WEEK;
    start.setDate(day.getDate() - length);
  }

  return Array.from({ length }, (_, i) => {
    const current = new Date(start);
    current.setDate(start.getDate() + i);
    return toDateKey(current);
  });
};

/**
 * Tie-break stats of a player for a given day (see getTiebreakWindow).
 * Only days with at least one time count; on those days a player without a
 * time (0 or absent from the results) has missed the day.
 * @param {string} playerName - Player name
 * @param {Object} scores - All scores, keyed by date
 * @param {string} dateKey - Day of the tie (YYYY-MM-DD)
 * @returns {{ missedDays: number, gamesPlayed: number, totalTime: number }}
 */
export const getTiebreakStats = (playerName, scores, dateKey) => {
  const stats = { missedDays: 0, gamesPlayed: 0, totalTime: 0 };
  if (!scores) return stats;

  getTiebreakWindow(dateKey).forEach((key) => {
    const dayScore = scores[key];
    if (!isPlayedDay(dayScore)) return;

    const result = dayScore.results.find((r) => r.name === playerName);
    if (result && result.totalTime > 0) {
      stats.gamesPlayed += 1;
      stats.totalTime += result.totalTime;
    } else {
      stats.missedDays += 1;
    }
  });

  return stats;
};

/**
 * Compare two players tied on time by the weekly tie-break:
 * 1. who missed no day wins over who missed any day;
 * 2. lowest average time in the window (no games = no average = last).
 * Averages are compared by cross-multiplication to avoid float rounding.
 * @returns {number} Negative if a wins, positive if b wins, 0 if still tied
 */
const compareTiebreakStats = (a, b) => {
  const aMissed = a.missedDays > 0;
  const bMissed = b.missedDays > 0;
  if (aMissed !== bMissed) return aMissed ? 1 : -1;

  if (a.gamesPlayed === 0 || b.gamesPlayed === 0) {
    return (a.gamesPlayed === 0) - (b.gamesPlayed === 0);
  }
  return a.totalTime * b.gamesPlayed - b.totalTime * a.gamesPlayed;
};

/**
 * Order the results of a day. Single source of truth for the daily ranking.
 * 1. Players with time > 0 before players with time 0.
 * 2. Lowest time first.
 * 3. Same time: weekly tie-break (see compareTiebreakStats).
 * 4. Still tied (and among players with time 0): name (localeCompare).
 * @param {Object} dayScore - Day score ({ date, results })
 * @param {Object} [scores] - All scores, used by the weekly tie-break
 * @returns {Array} New array with the ordered results ([] if no results)
 */
export const sortDailyResults = (dayScore, scores = {}) => {
  if (!dayScore?.results) return [];

  const statsCache = new Map();
  const statsOf = (name) => {
    if (!statsCache.has(name)) {
      statsCache.set(name, getTiebreakStats(name, scores, dayScore.date));
    }
    return statsCache.get(name);
  };

  return [...dayScore.results].sort((a, b) => {
    const aPlayed = a.totalTime > 0;
    const bPlayed = b.totalTime > 0;
    if (aPlayed !== bPlayed) return aPlayed ? -1 : 1;

    if (aPlayed) {
      const timeDiff = a.totalTime - b.totalTime;
      if (timeDiff !== 0) return timeDiff;

      const tiebreak = compareTiebreakStats(statsOf(a.name), statsOf(b.name));
      if (tiebreak !== 0) return tiebreak;
    }

    return a.name.localeCompare(b.name);
  });
};

/**
 * Calculate player stats based on scores
 * @param {string} playerName - Player name
 * @param {Object} scores - Object with all scores
 * @returns {Object} Player stats
 */
export const calculatePlayerStats = (playerName, scores) => {
  if (!scores || !playerName) return null;

  let wins = 0;
  let podiums = 0;
  let bestTime = Infinity;
  let totalTime = 0;
  let gameCount = 0;
  const timeHistory = [];

  Object.values(scores).forEach((dayScore) => {
    if (!dayScore.results) return;

    const sortedDay = sortDailyResults(dayScore, scores);
    const playerResult = sortedDay.find((p) => p.name === playerName);

    if (playerResult && playerResult.totalTime > 0) {
      const rank = sortedDay.indexOf(playerResult) + 1;
      if (rank === 1) wins++;
      if (rank <= 3) podiums++;

      bestTime = Math.min(bestTime, playerResult.totalTime);
      totalTime += playerResult.totalTime;
      gameCount++;
      timeHistory.push({
        date: new Date(dayScore.date + "T12:00:00").toLocaleDateString(
          "pt-BR",
          { day: "2-digit", month: "2-digit" },
        ),
        time: playerResult.totalTime,
      });
    }
  });

  return {
    name: playerName,
    wins,
    podiums,
    bestTime: bestTime === Infinity ? "N/A" : bestTime,
    avgTime: gameCount > 0 ? (totalTime / gameCount).toFixed(0) : "N/A",
    timeHistory: timeHistory.sort(
      (a, b) =>
        new Date(a.date.split("/").reverse().join("-")) -
        new Date(b.date.split("/").reverse().join("-")),
    ),
  };
};

/**
 * Calculate daily podium
 * @param {Object} dayScore - Day score
 * @param {Object} [scores] - All scores, used by the weekly tie-break
 * @returns {Array} Array of ordered players
 */
export const calculateDailyPodium = (dayScore, scores = {}) => {
  if (
    !dayScore ||
    !dayScore.results ||
    dayScore.results.every((r) => r.totalTime === 0)
  ) {
    return null;
  }

  return sortDailyResults(dayScore, scores);
};

/**
 * Calculate weekly podium
 * @param {Array} players - List of players
 * @param {Object} scores - All scores
 * @param {Date} selectedDate - Selected date
 * @returns {Array} Array of ordered players
 */
export const calculateWeeklyPodium = (players, scores, selectedDate) => {
  const SUNDAY_DAY_OF_WEEK = 0;

  if (!players) return null;

  // Use the original date without UTC conversion
  const startOfWeek = new Date(selectedDate);
  const dayOfWeek = startOfWeek.getDay();

  // Calculate the start of the week (Monday)
  // If it's Sunday (dayOfWeek = 0), we need to go back 6 days to get to Monday
  // For other days, we go back (dayOfWeek - 1) days to get to Monday
  const daysToSubtract = dayOfWeek === SUNDAY_DAY_OF_WEEK ? 6 : dayOfWeek - 1;
  startOfWeek.setDate(startOfWeek.getDate() - daysToSubtract);

  const weeklyWins = players.reduce((acc, name) => ({ ...acc, [name]: 0 }), {});
  const weeklyTimes = players.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {},
  );
  const weeklyGames = players.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {},
  );
  const weeklyActivePlayers = new Set(); // Track players who have played at least once

  for (let i = 0; i < DAYS_IN_WEEK; i++) {
    const currentDate = new Date(startOfWeek);
    currentDate.setDate(startOfWeek.getDate() + i);
    const currentDateString = toDateKey(currentDate);
    const dayScore = scores[currentDateString];

    if (
      dayScore &&
      dayScore.results &&
      dayScore.results.some((r) => r.totalTime > 0)
    ) {
      const sortedDay = sortDailyResults(dayScore, scores);
      const winner = sortedDay[0];

      if (winner && winner.totalTime > 0) {
        const weight = dayScore.dayOfWeek === SUNDAY_DAY_OF_WEEK ? 3 : 1;
        weeklyWins[winner.name] += weight;
      }

      // Sum the time of all players with valid times (totalTime > 0)
      dayScore.results.forEach((result) => {
        if (result.totalTime > 0) {
          weeklyTimes[result.name] += result.totalTime;
          weeklyGames[result.name] += 1; // Count games played
        }
        // Mark all players as active, even with 0 time
        weeklyActivePlayers.add(result.name);
      });
    }
  }

  // Include all players who have played at least once in the week
  const activePlayers = players.filter((player) =>
    weeklyActivePlayers.has(player),
  );

  return Object.entries(weeklyWins)
    .filter(([name]) => activePlayers.includes(name)) // Only include active players
    .map(([name, wins]) => ({
      name,
      wins,
      totalTime: weeklyTimes[name],
      gamesPlayed: weeklyGames[name],
    }))
    .sort((a, b) => {
      // 1. Order by score (highest first)
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }

      // 2. If score is equal, order by number of games played (highest first)
      if (a.gamesPlayed !== b.gamesPlayed) {
        return b.gamesPlayed - a.gamesPlayed;
      }

      // 3. If games played is equal, order by total time of all days (first)
      if (a.totalTime !== b.totalTime) {
        return a.totalTime - b.totalTime;
      }

      // 4. If time is equal, order alphabetically
      return a.name.localeCompare(b.name);
    });
};

/**
 * Calculate monthly podium
 * @param {Array} players - List of players
 * @param {Object} scores - All scores
 * @param {Date} selectedDate - Selected date
 * @returns {Array} Array of ordered players
 */
export const calculateMonthlyPodium = (players, scores, selectedDate) => {
  if (!players) return null;

  const SUNDAY_DAY_OF_WEEK = 0;
  const SUNDAY_WEIGHT = 3;
  const WEEKDAY_WEIGHT = 1;

  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const monthlyWins = players.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {},
  );
  const monthlyTimes = players.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {},
  );
  const monthlyGames = players.reduce(
    (acc, name) => ({ ...acc, [name]: 0 }),
    {},
  );

  Object.values(scores).forEach((score) => {
    const scoreDate = new Date(score.date + "T12:00:00");
    if (scoreDate.getFullYear() === year && scoreDate.getMonth() === month) {
      if (score.results && !score.results.every((r) => r.totalTime === 0)) {
        const sortedDay = sortDailyResults(score, scores);
        const winner = sortedDay[0];
        if (winner && winner.totalTime > 0) {
          const weight =
            score.dayOfWeek === SUNDAY_DAY_OF_WEEK
              ? SUNDAY_WEIGHT
              : WEEKDAY_WEIGHT;
          monthlyWins[winner.name] += weight;
        }

        // Sum the time of players with totalTime > 0 (not just wins)
        score.results.forEach((result) => {
          if (result.totalTime > 0) {
            monthlyTimes[result.name] += result.totalTime;
            monthlyGames[result.name] += 1; // Count games played
          }
        });
      }
    }
  });

  return Object.entries(monthlyWins)
    .map(([name, wins]) => ({
      name,
      wins,
      totalTime: monthlyTimes[name],
      gamesPlayed: monthlyGames[name],
    }))
    .sort((a, b) => {
      // 1. Order by score (highest first)
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }

      // 2. If score is equal, order by number of games played (highest first)
      if (a.gamesPlayed !== b.gamesPlayed) {
        return b.gamesPlayed - a.gamesPlayed;
      }

      // 3. If games played is equal, order by total time of all days (first)
      if (a.totalTime !== b.totalTime) {
        return a.totalTime - b.totalTime;
      }

      // 4. If time is equal, order alphabetically
      return a.name.localeCompare(b.name);
    });
};

/**
 * Validate if at least one time was inserted
 * @param {Object} times - Object with times of players
 * @param {boolean} isSunday - If it is Sunday
 * @returns {boolean} If there is at least one valid time
 */
export const validateTimes = (times, isSunday) => {
  const results = Object.values(times).map((timeData) => {
    const time = Number(timeData?.time || 0);
    const bonusTime = isSunday ? Number(timeData?.bonusTime || 0) : 0;
    return time + bonusTime;
  });

  return results.some((totalTime) => totalTime > 0);
};

/**
 * Calculate the week range for display
 * @param {Date} selectedDate - Selected date
 * @returns {string} String formatted week range
 */
export const getWeekRange = (selectedDate) => {
  if (!selectedDate || !(selectedDate instanceof Date)) {
    return "";
  }

  // Constants for week calculation
  const SUNDAY_DAY_OF_WEEK = 0;
  const DAYS_TO_SUNDAY = -6; // Days to subtract when current day is Sunday
  const DAYS_TO_MONDAY = 1; // Days to subtract for other days of the week
  const DAYS_IN_WEEK = 7;

  const monday = new Date(selectedDate);
  const day = monday.getDay();
  const diff =
    monday.getDate() -
    day +
    (day === SUNDAY_DAY_OF_WEEK ? DAYS_TO_SUNDAY : DAYS_TO_MONDAY);
  monday.setDate(diff);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + (DAYS_IN_WEEK - 1));
  const format = (d) =>
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${format(monday)} - ${format(sunday)}`;
};

/**
 * Get the formatted month name
 * @param {Date} selectedDate - Selected date
 * @returns {string} Formatted month name
 */
export const getMonthName = (selectedDate) => {
  if (!selectedDate || !(selectedDate instanceof Date)) {
    return "";
  }
  return selectedDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
};
