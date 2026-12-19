(function (root) {
  'use strict';
  function resolveAimAngle(options) {
    const o = options || {};
    const shipAngle = Number.isFinite(o.shipAngle) ? o.shipAngle : 0;
    if (o.noseMode === true) return shipAngle;
    if (o.touchAimActive === true && Number.isFinite(o.touchAimAngle)) return o.touchAimAngle;
    if (o.coarsePointer === true) return shipAngle;
    return Number.isFinite(o.cursorAngle) ? o.cursorAngle : shipAngle;
  }
  const api = { resolveAimAngle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PREDEL_AIM = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
