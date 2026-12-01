/* Earnings distribution statistics and boxplot rendering. */

(function () {
  "use strict";

  const money = d3.format("$,.0f");

  const colors = {
    CSU: "#6250d6",
    UC: "#eb6834",
    neutral: "#777777",
  };

  function summarize(values) {
    const sorted = values.filter(Number.isFinite).sort(d3.ascending);

    if (!sorted.length) return null;

    const q1 = d3.quantileSorted(sorted, 0.25);
    const median = d3.quantileSorted(sorted, 0.5);
    const q3 = d3.quantileSorted(sorted, 0.75);

    const iqr = q3 - q1;

    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;

    const inside = sorted.filter((v) => v >= lowerFence && v <= upperFence);

    return {
      n: sorted.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      q1,
      median,
      q3,
      iqr,
      low: inside[0],
      high: inside[inside.length - 1],
      outliers: sorted.filter((v) => v < lowerFence || v > upperFence),
    };
  }

  function render(container, groups, options) {
    const root = d3.select(container);
    const stage = options.stage ?? 3;

    root.selectAll("*").remove();

    const rows = groups
      .map((g) => ({
        ...g,
        stats: summarize(g.values),
      }))
      .filter((g) => g.stats)
      .sort((a, b) => b.stats.median - a.stats.median);

    if (!rows.length) {
      root.append("p").text("No available earnings records.");
      return rows;
    }

    const W = 800;
    const H = Math.max(340, rows.length * 48 + 90);

    const M = {
      top: 40,
      right: 90,
      bottom: 40,
      left: 155,
    };

    const endpoints = rows.flatMap((r) =>
      options.outliers
        ? [r.stats.min, r.stats.max]
        : [r.stats.low, r.stats.high],
    );

    const min = d3.min(endpoints);
    const max = d3.max(endpoints);

    const upperLimit = options.upperLimit ?? Infinity;
    const upperWhisker = d3.max(rows, (r) => r.stats.high);

    const displayMax = Math.max(upperWhisker, Math.min(max, upperLimit));

    // A logarithmic axis cannot represent zero or negative pay.
    const logAllowed = min > 0;
    const useLog = options.scale === "log" && logAllowed;

    const x = useLog
      ? d3.scaleLog().domain([min * 0.95, max * 1.05])
      : d3
          .scaleLinear()
          .domain([Math.min(0, min), Math.max(1, displayMax * 1.05)]);

    x.nice().range([M.left, W - M.right]);

    const y = d3
      .scaleBand()
      .domain(rows.map((r) => r.id))
      .range([M.top, H - M.bottom])
      .padding(0.3);

    const svg = root
      .append("svg")
      .attr("xmlns", "http://www.w3.org/2000/svg")
      .attr("viewBox", `0 0 ${W} ${H}`)
      .attr("width", W)
      .attr("height", H)
      .attr("font-family", "Newsreader, Georgia, serif")
      .attr("role", "img")
      .attr("aria-label", "Earnings distribution boxplots");

    svg.append("rect").attr("width", W).attr("height", H).attr("fill", "#fff");

    const axis = svg
      .append("g")
      .attr("transform", `translate(0,${M.top})`)
      .call(
        d3
          .axisTop(x)
          .ticks(6)
          .tickSize(-(H - M.top - M.bottom))
          .tickFormat((v) => `$${d3.format("~s")(v)}`),
      );

    axis.select(".domain").remove();

    axis.selectAll("line").attr("stroke", "#e8e8e8");

    axis.selectAll("text").attr("fill", "#767676").attr("font-size", 13);

    rows.forEach((row) => {
      const s = row.stats;
      const yy = y(row.id) + y.bandwidth() / 2;
      const bh = Math.min(rows.length <= 2 ? 44 : 28, y.bandwidth());

      const color = colors[row.system] || colors.neutral;

      const g = svg
        .append("g")
        .attr("class", "ee-box-row")
        .style(
          "opacity",
          options.focus?.length && !options.focus.includes(row.id) ? 0.18 : 1,
        );

      // Group name.
      g.append("text")
        .attr("x", M.left - 14)
        .attr("y", yy - 3)
        .attr("text-anchor", "end")
        .attr("font-size", 15)
        .attr("font-weight", 600)
        .text(row.name);

      // Sample size.
      g.append("text")
        .attr("x", M.left - 14)
        .attr("y", yy + 14)
        .attr("text-anchor", "end")
        .attr("font-size", 12)
        .attr("fill", "#767676")
        .text(`n = ${d3.format(",")(s.n)}`);

      // Whisker.
      g.append("line")
        .attr("x1", x(s.low))
        .attr("x2", x(s.high))
        .attr("y1", yy)
        .attr("y2", yy)
        .attr("stroke", color)
        .attr("stroke-width", 1.5)
        .attr("class", "ee-box-whisker");

      // Whisker caps.
      [s.low, s.high].forEach((v) => {
        g.append("line")
          .attr("x1", x(v))
          .attr("x2", x(v))
          .attr("y1", yy - 7)
          .attr("y2", yy + 7)
          .attr("stroke", color)
          .attr("class", "ee-box-range");
      });

      // Interquartile range.
      g.append("rect")
        .attr("x", x(s.q1))
        .attr("y", yy - bh / 2)
        .attr("width", Math.max(1, x(s.q3) - x(s.q1)))
        .attr("height", bh)
        .attr("fill", color)
        .attr("fill-opacity", 0.18)
        .attr("stroke", color)
        .attr("stroke-width", 1.5)
        .attr("class", "ee-box-range");

      // Median.
      g.append("line")
        .attr("x1", x(s.median))
        .attr("x2", x(s.median))
        .attr("y1", yy - bh / 2)
        .attr("y2", yy + bh / 2)
        .attr("stroke", "#111")
        .attr("stroke-width", 2.5)
        .attr("class", "ee-box-median");

      // Statistical outliers.
      if (options.outliers) {
        const limit = x.domain()[1];

        g.selectAll("circle")
          .data(s.outliers.filter((v) => v <= limit))
          .join("circle")
          .attr("class", "ee-box-outlier")
          .attr("cx", (d) => x(d))
          .attr("cy", yy)
          .attr("r", 2)
          .attr("fill", color)
          .attr("fill-opacity", 0.25)
          .append("title")
          .text((d) => `Reported value: ${money(d)}`);

        const beyond = s.outliers.filter((v) => v > limit);

        if (beyond.length) {
          g.append("path")
            .attr("class", "ee-box-outlier")
            .attr("d", "M-8,-6 L0,0 L-8,6 Z")
            .attr("transform", `translate(${x(limit)},${yy})`)
            .attr("fill", color)
            .append("title")
            .text(
              `Off-scale outliers (${beyond.length}): ` +
                beyond.map(money).join(", "),
            );
        }
      }

      // Median value.
      g.append("text")
        .attr("x", W - M.right + 12)
        .attr("y", yy + 4)
        .attr("font-size", 14)
        .attr("font-weight", 600)
        .text(money(s.median));

      // Native tooltip with exact statistics.
      g.append("title").text(
        [
          row.name,
          `Observations: ${s.n}`,
          `Minimum: ${money(s.min)}`,
          `Q1: ${money(s.q1)}`,
          `Median: ${money(s.median)}`,
          `Q3: ${money(s.q3)}`,
          `Maximum: ${money(s.max)}`,
          `IQR: ${money(s.iqr)}`,
          `Lower whisker: ${money(s.low)}`,
          `Upper whisker: ${money(s.high)}`,
          `Potential outliers: ${s.outliers.length}`,
        ].join("\n"),
      );
    });

    svg
      .append("text")
      .attr("x", W - M.right + 12)
      .attr("y", 20)
      .attr("font-size", 13)
      .attr("fill", "#767676")
      .text("Median");

    svg
      .append("text")
      .attr("x", (M.left + W - M.right) / 2)
      .attr("y", H - 8)
      .attr("text-anchor", "middle")
      .attr("font-size", 13)
      .attr("fill", "#555")
      .text(
        useLog
          ? "Earnings in 2024 dollars · logarithmic scale"
          : "Earnings in 2024 dollars",
      );

    const duration =
      options.animate &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 450
        : 0;

    svg
      .selectAll(".ee-box-whisker, .ee-box-range")
      .style("opacity", 0)
      .transition()
      .duration(duration)
      .style("opacity", stage >= 1 ? 1 : 0);

    svg
      .selectAll(".ee-box-outlier")
      .style("opacity", 0)
      .transition()
      .duration(duration)
      .style("opacity", stage >= 2 ? 1 : 0);

    svg
      .selectAll(".ee-box-median")
      .style("opacity", 0)
      .transition()
      .duration(duration)
      .style("opacity", 1);

    return rows;
  }

  window.EarningsBoxplot = {
    summarize,
    render,
  };
})();
