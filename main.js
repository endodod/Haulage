'use strict';
// ======================= boot & loop =======================
function boot() {
  resize();
  genWorld();
  TERRAIN = makeTerrain();
  const loaded = loadGame();
  if (!loaded) newGame();
  initUI();
  initTips();
  initWiki();
  focusChapter();
  if (!loaded) { saveCheckpoint(); openWelcome(oldSaveFound(), loadFailed); }
  else if (S.over) HOOK.gameOver('reputation hit zero');
  $('loading').remove();
  renderTop(); renderGoal(); renderContracts(); refreshDock();
  let last = performance.now(), uiT = 0, miniT = 0, saveT = 0, ledT = 0;
  function frame(now) {
    // low performance mode (point 130): at most 30 frames a second; the skipped time carries over to the next frame
    if (LOWFX && now - last < 30) { requestAnimationFrame(frame); return; }
    const rdt = Math.min(.1, (now - last) / 1000); last = now;
    stepCam(rdt);
    const sdt = rdt * SPEED;
    let rem = sdt;
    while (rem > 1e-6) { const st = Math.min(rem, 1 / 30); tick(st); rem -= st; }
    updateFX(rdt); emitSmoke(sdt); tipsTick(rdt);
    render(now / 1000, rdt);
    uiT -= rdt; if (uiT <= 0) { uiT = LOWFX ? .4 : .2; renderTop(); renderGoal(); renderContracts(); renderInspector(); renderResearch(); renderProblems(); refreshDock(); renderFleet(); renderRoutesList(); }
    ledT -= rdt; if (ledT <= 0) { ledT = 1; renderStats(); }
    miniT -= rdt; if (miniT <= 0) { miniT = LOWFX ? .5 : .25; drawMini(); }
    saveT -= rdt; if (saveT <= 0) { saveT = 15; saveGame(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.__game = { get S() { return S; }, BY, KINDS, placeBuilding, canPlace, planRoad, buildRoad, tick, townById, upgradeBuilding, planRail, planAir, planSea, planCable, planLink, buildLink, doResearch, cam, UIS, setSpeed, comp, ensureNets, W, CHAPTERS, checkGoals, completeChapter, acceptOffer, makeOffer, retryChapter, saveGame, loadGame, repChange, dayTick, upkeepPerDay, tileOpen, regionOpen, chapterDaysLeft, linkDemand, buildingStatus, removeBuilding, startLandmark, landmarkState, enterFreePlay, newGame, makeEvent, findJob, linkFar, frostReserve, chapterStars, openLedger, openStats, fleetNow, collectProblems, pickVehicle, selectVehicle, toggleSupply, togglePhoto, get photoOn() { return photoOn; }, spoilTick, refitReefer, planAirship, borrow, repay, spawnVillageSite, assignWorkers, isMarket, marketPrice, chainOffer, happiness, pollutersNear, setLoop, canLoop, lineOf, get SPEED() { return SPEED; } };
}
requestAnimationFrame(() => setTimeout(boot, 20));
