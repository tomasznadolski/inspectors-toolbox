/* Pure gauge parsing + linear interpolation helpers.
   Used by the Interpolation page in the browser; also loadable in node for tests. */
(function (global) {
  'use strict';

  // Parse a gauge string into total inches (number) or null.
  // Accepts: 12-6 1/2 | 12' 6 1/2" | 12-6.5 | 150.5 (decimal feet if it contains ' or -,
  // plain numbers are treated as total inches when > 300, else decimal feet is NOT assumed:
  // a bare number is read as decimal feet only when it contains a '.' and is < 100;
  // otherwise a bare integer is total inches if >= 24, else feet).
  // To stay unambiguous the UI asks for feet-inches format; this parser is forgiving.
  function parseFraction(s) {
    s = String(s).trim();
    var m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) + parseInt(m[2], 10) / parseInt(m[3], 10);
    m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) / parseInt(m[2], 10);
    var f = parseFloat(s);
    return isNaN(f) ? null : f;
  }

  function parseGauge(input) {
    if (input === null || input === undefined) return null;
    var s = String(input).trim().replace(/″/g, '"').replace(/′/g, "'");
    if (!s) return null;
    // feet-inches forms: 12-6 1/2 | 12'6 1/2" | 12 - 6.5
    var m = s.match(/^(\d+)\s*(?:'|-|ft\.?)\s*(.*)$/i);
    if (m) {
      var feet = parseInt(m[1], 10);
      var rest = m[2].replace(/"/g, '').trim();
      var inches = rest === '' ? 0 : parseFraction(rest);
      if (inches === null) return null;
      return feet * 12 + inches;
    }
    // bare fraction of an inch, e.g. "6 1/2" with no feet -> treat as inches
    if (/^\d+\s+\d+\s*\/\s*\d+$/.test(s) || /^\d+\s*\/\s*\d+$/.test(s)) {
      return parseFraction(s.replace(/"/g, ''));
    }
    var v = parseFloat(s.replace(/"/g, ''));
    if (isNaN(v)) return null;
    // bare number: decimal feet when it has a decimal point and is < 100, else total inches
    if (s.indexOf('.') !== -1 && v < 100) return v * 12;
    return v;
  }

  // points: array of [gaugeInches, volume] sorted ascending by gauge.
  // Returns { volume, low, high } where low/high are the bracketing points used,
  // or null when the gauge is outside the table range (no extrapolation).
  function interpolate(points, gaugeInches) {
    if (!points || points.length < 2 || gaugeInches === null) return null;
    var pts = points.slice().sort(function (a, b) { return a[0] - b[0]; });
    if (gaugeInches < pts[0][0] || gaugeInches > pts[pts.length - 1][0]) return null;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i][0] === gaugeInches) return { volume: pts[i][1], low: pts[i], high: pts[i] };
      if (pts[i][0] > gaugeInches) {
        var lo = pts[i - 1], hi = pts[i];
        var frac = (gaugeInches - lo[0]) / (hi[0] - lo[0]);
        return { volume: lo[1] + frac * (hi[1] - lo[1]), low: lo, high: hi };
      }
    }
    return null;
  }

  var api = { parseGauge: parseGauge, interpolate: interpolate };
  global.Interp = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
