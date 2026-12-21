// Rain, drizzle, and branching lightning adapted from weather-animations 1.1.1,
// Copyright (c) 2026 Marc, MIT. See weather-animations.LICENSE.txt.
import { conditions } from "./conditions.js";
const rand = Math.random;
const scaleBy = (depth, min) => min + depth * (1 - min);
function drop(weather, width, height) {
    const depth = rand();
    const light = weather === "drizzle";
    const storm = weather === "storm";
    return {
        x: rand() * (width + 100) - 50,
        y: rand() * height,
        speed: (storm ? 900 + rand() * 300 : light ? 420 + rand() * 160 : 650 + rand() * 200)
            * scaleBy(depth, .55),
        length: (storm ? 20 + rand() * 14 : light ? 6 + rand() * 6 : 14 + rand() * 10)
            * scaleBy(depth, .5),
        alpha: (light ? .22 + rand() * .24 : .4 + rand() * .4) * scaleBy(depth, .5),
        depth
    };
}
// Subdivide each segment to produce the fine forks of a lightning channel.
function channel(points, detail) {
    if (!detail)
        return points;
    const fine = [points[0]];
    for (let i = 1; i < points.length; i++) {
        const [a, b] = points[i - 1], [x, y] = points[i];
        fine.push([(a + x) / 2 + (rand() - .5) * (y - b), (y + b) / 2], [x, y]);
    }
    return channel(fine, detail - 1);
}
function lightning(width, height, right) {
    let x = width * (right ? .85 : .15);
    const main = [[x, -.01 * height]];
    for (let i = 1; i <= 10; i++) {
        x += (rand() - .5) * height * .09;
        x = Math.max(.04 * width, Math.min(.96 * width, x));
        main.push([x, height * i * .076]);
    }
    const paths = [channel(main, 4)];
    for (let j = 1; j < 8; j++) {
        let [u, v] = main[j];
        const side = [[u, v]];
        const sign = rand() < .5 ? -1 : 1;
        for (let i = 0; i < 5; i++) {
            u += sign * (.009 + rand() * .036) * height;
            v += (.01 + rand() * .06) * height;
            side.push([u, v]);
        }
        paths.push(channel(side, 3));
    }
    return paths;
}
function illuminate(ctx, paths, power) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const { width, height } = ctx.canvas;
    const glow = ctx.createRadialGradient(paths[0][0][0], 0, 2, paths[0][0][0], 0, height * .93);
    glow.addColorStop(0, "#afc3ff");
    glow.addColorStop(1, "#8177ff00");
    ctx.globalAlpha = power * .58;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    paths.forEach((points, i) => {
        ctx.beginPath();
        for (const [x, y] of points)
            ctx.lineTo(x, y);
        ctx.globalAlpha = power * (i ? .3 : 1);
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#9dbfff70";
        ctx.lineWidth = i ? 1.5 : 5;
        ctx.shadowColor = "#91afff";
        ctx.shadowBlur = i ? 0 : 18;
        ctx.stroke();
        ctx.lineWidth = i ? .6 : 1.5;
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "white";
        ctx.stroke();
    });
    ctx.restore();
}
// Cache a lens-like sprite so beads cost a single draw each.
function beadTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext("2d");
    const fill = ctx.createRadialGradient(16, 18, 1, 16, 16, 15);
    fill.addColorStop(0, "#9bbed225");
    fill.addColorStop(.68, "#30415c42");
    fill.addColorStop(.88, "#0a18358a");
    fill.addColorStop(.97, "#d5f3ff59");
    fill.addColorStop(1, "#d5f3ff00");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 32, 32);
    ctx.strokeStyle = "#ffffffc4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(16, 16, 11, .8, 2.15);
    ctx.stroke();
    ctx.fillStyle = "#ffffffde";
    ctx.beginPath();
    ctx.arc(10, 9, 2.5, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
}
// Pre-render soft flakes, ice pellets and airborne grit once per weather change.
function particleSprite(weather) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const g = sprite.getContext("2d");
    const ice = weather === "hail" || weather === "sleet";
    const fill = g.createRadialGradient(ice ? 11 : 16, ice ? 9 : 16, 1, 16, 16, 16);
    const colors = ice ? ["#fff", "#daefff", "#8ab4df", "#98bde400"] :
        weather === "smoke" ? ["#322828", "#382627c0", "#60473320", "#57352900"] :
            weather === "dust" ? ["#ffdda5", "#9a481fb0", "#8c401345", "#8c401300"] :
                ["#fff", "#f3faffed", "#ffffff45", "#ffffff00"];
    [0, .47, .79, 1].forEach((stop, i) => fill.addColorStop(stop, colors[i]));
    g.fillStyle = fill;
    g.fillRect(0, 0, 32, 32);
    return sprite;
}
function airborne(weather, ctx, count) {
    const { width, height } = ctx.canvas;
    const hail = weather === "hail", sleet = weather === "sleet";
    const blizzard = weather === "blizzard", flurries = weather === "flurries";
    const dust = weather === "dust", smoke = weather === "smoke", wind = weather === "wind";
    const sprite = particleSprite(weather);
    const size = hail ? 5.5 : sleet ? 2.6 : dust || smoke ? 2.4 : blizzard ? 3 : 4.6;
    const fall = hail ? 780 : sleet ? 510 : blizzard ? 285 : smoke ? -46 : dust || wind ? 0 : 95;
    const drift = wind ? 600 : dust ? 245 : blizzard ? 690 : flurries ? 106 :
        hail || sleet ? 120 : smoke ? 39 : 31;
    const motes = Array.from({ length: count }, () => {
        const depth = rand();
        return {
            x: rand() * width, y: rand() * height, phase: rand() * Math.PI * 2,
            depth: scaleBy(depth, .29), radius: .7 + size * depth ** 2,
            velocity: fall * scaleBy(depth, .4) * (.8 + .4 * rand()),
            bounced: false
        };
    });
    return (time, dt) => {
        const gust = drift * (1 + .36 * Math.sin(time * 1.35) + .15 * Math.cos(time * 3.6));
        for (const m of motes) {
            const sway = Math.sin(m.phase + time * (1 + m.depth));
            const dx = -gust * m.depth + sway * (flurries ? 65 : 21);
            const dy = m.velocity + (wind || dust || blizzard ? 60 : 8) * sway;
            m.x += dx * dt;
            m.y += dy * dt;
            if (hail && m.bounced)
                m.velocity += 1700 * dt;
            if (hail && !m.bounced && m.y >= height - m.radius) {
                m.y = height - m.radius;
                m.bounced = true;
                m.velocity *= -.4;
            }
            if (m.y > height + 12 || m.y < -12) {
                m.y = m.y < 0 ? height + 10 : -10;
                m.x = rand() * width;
                if (hail) {
                    m.bounced = false;
                    m.velocity = fall * m.depth;
                }
            }
            if (m.x < -20)
                m.x += width + 40;
            if (m.x > width + 20)
                m.x -= width + 40;
            const r = m.radius;
            ctx.globalAlpha = m.depth * (smoke ? .66 : .97);
            if (wind) {
                // Brief glints along the gusts and tumbling leaves at the nearest depth.
                ctx.beginPath();
                if (m.depth > .76) {
                    ctx.fillStyle = m.phase > 3 ? "#b58433" : "#666c32";
                    ctx.ellipse(m.x, m.y, r * 1.8, r * (.15 + .55 * Math.abs(sway)), sway * 2, 0, Math.PI * 2);
                    ctx.fill();
                }
                else {
                    ctx.moveTo(m.x, m.y);
                    ctx.quadraticCurveTo(m.x + 36, m.y - sway * 8, m.x + 77, m.y - sway * 11);
                    ctx.strokeStyle = "#ffffff9e";
                    ctx.lineWidth = m.depth * 1.7;
                    ctx.stroke();
                }
            }
            else {
                if (blizzard || sleet || hail) {
                    ctx.beginPath();
                    ctx.moveTo(m.x, m.y);
                    ctx.lineTo(m.x - dx * .023, m.y - dy * .023);
                    ctx.lineWidth = r * .82;
                    ctx.strokeStyle = "#ddf3ff86";
                    ctx.stroke();
                }
                ctx.drawImage(sprite, m.x - r, m.y - r, 2 * r, 2 * r);
            }
        }
    };
}
// Crystals grow in from the edges of the glass and leave the chart unobscured.
function iceRim(width, height) {
    const rim = new Path2D();
    for (let i = 0; i < (width + height) / 6; i++) {
        const side = rand() < height / (width + height);
        const x = side ? (rand() < .5 ? 0 : width) : rand() * width;
        const y = side ? rand() * height : (rand() < .5 ? 0 : height);
        const angle = Math.atan2(height / 2 - y, width / 2 - x) + rand() - .5;
        const length = (6 + rand() ** 3 * 47) * Math.min(1, height / 400);
        for (let j = 0; j < 3; j++) {
            const a = angle + (j - 1) * Math.PI / 3;
            const dx = Math.cos(a) * length, dy = Math.sin(a) * length;
            rim.moveTo(x, y);
            rim.lineTo(x + dx, y + dy);
            for (let t = .2; t < .9; t += .2) {
                for (const sign of [-1, 1]) {
                    rim.moveTo(x + dx * t, y + dy * t);
                    rim.lineTo(x + dx * (t + .12) - dy * sign * .15, y + dy * (t + .12) + dx * sign * .15);
                }
            }
        }
    }
    return rim;
}
export function precipitation(canvas, weather, still, started) {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const light = weather === "drizzle", storm = weather === "storm";
    const area = width * height / 1e6;
    const { drops: density, particles } = conditions[weather];
    const count = Math.ceil(area * density);
    const airborneLayer = particles ? airborne(weather, ctx, Math.ceil(area * particles)) : undefined;
    const frost = weather === "freezing-rain" ? iceRim(width, height) : undefined;
    const showers = weather === "showers";
    const drops = Array.from({ length: count }, () => drop(weather, width, height));
    const beadCount = !density ? 0 : light || weather === "sleet" ? 100 : 270;
    const sprite = beadCount ? beadTexture() : undefined;
    const beads = Array.from({ length: Math.ceil(area * beadCount) }, () => ({
        x: rand() * width, y: rand() * height, radius: 1.5 + rand() ** 4 * 6,
        age: rand() * 6, period: 7 + rand() * 7
    }));
    let frame = 0, last = performance.now(), strike = -1, bolt = [];
    function paint(now) {
        const dt = Math.min(.06, (now - last) / 1000);
        last = now;
        ctx.clearRect(0, 0, width, height);
        const time = (now - started) / 1000;
        const intensity = showers && !still ? .56 + .42 * Math.sin(time * 2) : 1;
        const wind = (storm ? -.31 : showers ? -.28 : light ? -.065 : -.16) + Math.sin(now / 1200) * .044;
        ctx.strokeStyle = "#ddf0ff";
        for (const d of drops) {
            d.x += d.speed * wind * dt;
            d.y += d.speed * dt;
            if (d.y > height + 40) {
                d.y = -40;
                d.x = rand() * (width + 60);
            }
            if (d.x < -30)
                d.x += width + 60;
            ctx.globalAlpha = d.alpha * .68 * intensity;
            ctx.lineWidth = .34 + .81 * d.depth;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + wind * d.length, d.y + d.length);
            ctx.stroke();
        }
        if (sprite)
            for (const b of beads) {
                b.age += dt;
                if (b.age > b.period || b.y > height + 25) {
                    b.age = 0;
                    b.x = rand() * width;
                    b.y = rand() * height;
                }
                const speed = !frost && b.radius > 5 ? Math.min(170, Math.max(0, b.age - 3) ** 2 * 12) : 0;
                b.y += speed * dt;
                b.x += Math.sin(b.y / 22) * speed * dt * .045;
                const r = b.radius;
                ctx.globalAlpha = Math.min(1, b.age * 3, b.period - b.age) * .9;
                ctx.drawImage(sprite, b.x - r, b.y - r, r * 2, r * 2 + speed * .055);
            }
        airborneLayer?.(time, dt);
        if (frost) {
            ctx.globalAlpha = .66;
            ctx.lineWidth = .9;
            ctx.strokeStyle = "#f4fcff";
            ctx.stroke(frost);
        }
        if (storm) {
            // Keep strikes on the same clock through resizes and avoid rapid secondary flashes.
            const elapsed = now - started - 350;
            const cycle = Math.floor(Math.max(0, elapsed) / 4700);
            const age = elapsed % 4700;
            if (cycle !== strike) {
                strike = cycle;
                bolt = lightning(width, height, cycle % 2 === 0);
            }
            if (still || (age >= 0 && age < 760))
                illuminate(ctx, bolt, still ? .7 : Math.exp(-age / 200));
        }
        if (!still)
            frame = requestAnimationFrame(paint);
    }
    paint(last);
    return () => { cancelAnimationFrame(frame); ctx.clearRect(0, 0, width, height); };
}
