const screen = document.getElementById('faint');
function setup(game) {
    let down = false, discharge = false;
    window.HOOKS.death = () => {
        if (discharge)
            return false; // asıl respawn çalışsın
        if (down)
            return true;
        down = true;
        screen.classList.add('on');
        window.HOOKS.timeScale = .25;
        setTimeout(() => {
            const money = game.player.money;
            discharge = true;
            game.respawn();
            discharge = false;
            game.player.money = Math.max(0, money - 250);
            game.player.armor = 0;
            game.place(29.5, 0, Math.PI / 2); // acil servis kapısı
            window.HOOKS.timeScale = 1;
            screen.classList.remove('on');
            down = false;
        }, 3500);
        return true;
    };
}
window.GAME ? setup(window.GAME) : addEventListener('gta-ready', () => setup(window.GAME), { once: true });
export {};
