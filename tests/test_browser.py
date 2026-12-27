"""Play through the nested Aion path with a local signed-in test fixture."""

import socket
import threading
from time import monotonic, sleep

import pytest

pw = pytest.importorskip("playwright.sync_api")
uvicorn = pytest.importorskip("uvicorn")
expect = pw.expect


@pytest.fixture(scope="module")
def browser():
    with pw.sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        try:
            yield chromium
        finally:
            chromium.close()


@pytest.fixture
def game_url(signed_in):
    config = uvicorn.Config(signed_in, log_level="error", ws="none", lifespan="off")
    server = uvicorn.Server(config)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            deadline = monotonic() + 10
            while not server.started:
                assert worker.is_alive() and monotonic() < deadline, "Game server failed to start"
                sleep(0.01)
            yield f"http://127.0.0.1:{port}/agents/figure-8/game/"
        finally:
            server.should_exit = True
            worker.join(timeout=5)
            assert not worker.is_alive()


@pytest.fixture
def game(request, browser, game_url):
    phone = getattr(request, "param", "") == "phone"
    viewport = {"width": 390, "height": 844} if phone else {"width": 1440, "height": 900}
    page = browser.new_page(viewport=viewport, has_touch=phone, locale="en-US")
    errors = []

    def local_only(route):
        if route.request.url.startswith(game_url):
            route.continue_()
        else:
            errors.append(f"Request escaped the game path: {route.request.url}")
            route.abort()

    page.route("**/*", local_only)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("requestfailed", lambda req: errors.append(req.url))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda res: errors.append(res.url) if not res.ok else None)
    page.set_default_timeout(10000)
    try:
        response = page.goto(game_url + "index.html#test")
        assert response.status == 200
        yield page
        assert not errors
    finally:
        page.close()


def wait_for(game, expression, arg=None):
    # Playwright's wait_for_function can use string eval, which the game's CSP
    # disallows. Read the state once per animation frame without changing CSP.
    deadline = monotonic() + 10
    while not game.evaluate(expression, arg):
        assert monotonic() < deadline, expression
        game.evaluate("new Promise(resolve => requestAnimationFrame(resolve))")


@pytest.mark.parametrize("game", ["phone"], indirect=True)
def test_daily_run_responds_to_touch(game):
    # Upstream's #test exposes the skaters. All movement comes from browser input.
    game.locator("#btnDaily").tap()
    expect(game.locator("body")).to_have_attribute("data-screen", "play")
    wait_for(game, "fe.g.t > 0 && fe.g.charms.length === 1")
    heading = game.evaluate("fe.g.sk[0].h")
    cdp = game.context.new_cdp_session(game)
    cdp.send("Input.dispatchTouchEvent", {
        "type": "touchStart", "touchPoints": [{"x": 330, "y": 535}],
    })
    try:
        wait_for(game, "h => fe.input.kind === 'touch' && Math.abs(fe.g.sk[0].h - h) > 0.1", arg=heading)
    finally:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        cdp.detach()
    game.locator("#btnPause").tap()
    expect(game.locator("#pauseCharms li")).to_have_count(1)
    game.locator("#btnResume").tap()
    expect(game.locator("body")).to_have_attribute("data-screen", "play")


def test_solo_and_two_player_keyboard_turns(game):
    game.locator("#btnPlay").click()
    wait_for(game, "fe.g.t > 0 && fe.g.sk.length === 1")
    game.keyboard.press("p")
    expect(game.locator("#btnResume")).to_be_visible()
    game.locator("#btnQuit").click()
    game.locator("#btnDuel").click()
    wait_for(game, "fe.g.sk.length === 2")
    game.keyboard.down("a")
    game.keyboard.down("ArrowRight")
    wait_for(game, "fe.g.sk[0].om < -0.1 && fe.g.sk[1].om > 0.1")
    game.keyboard.up("a")
    game.keyboard.up("ArrowRight")
    game.keyboard.press("Escape")
    expect(game.locator("#pause.duel")).to_be_visible()
