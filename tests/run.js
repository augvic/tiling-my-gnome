// Dev-level checks of the shell-independent components, run with: make test
import Cairo from 'cairo';
import System from 'system';

const root = `${System.programPath.replace(/\/tests\/run\.js$/, '')}/build/tiling_my_gnome`;
const { GradientParser, InvalidGradientError } = await import(`file://${root}/gradient_parser/index.js`);
const { BorderPainter } = await import(`file://${root}/border_painter/index.js`);
const { Layouts, Dwindle, Master, Grid, Columns, Monocle, WeightedSplit } = await import(`file://${root}/tiler/layouts/index.js`);
const { BoundaryResizer } = await import(`file://${root}/tiler/boundary_resizer/index.js`);
const { GapApplier } = await import(`file://${root}/tiler/gap_applier/index.js`);
const { NeighborFinder } = await import(`file://${root}/tiler/neighbor_finder/index.js`);

let failures = 0;
let passed = 0;
function check(name, condition, detail = '') {
    if (condition) { passed++; return; }
    failures++;
    print(`FAIL ${name} ${detail}`);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── GradientParser ───────────────────────────────────────────────────────
const parser = new GradientParser();
const g = parser.parse('rgba(33ccffee) rgba(00ff99ee) 45deg');
check('two colors', g.colors.length === 2);
check('angle', g.angle === 45);
check('hex channel', Math.abs(g.colors[0].red - 0x33 / 255) < 1e-9);
check('alpha', Math.abs(g.colors[0].alpha - 0xee / 255) < 1e-9);
check('format roundtrip', parser.format(g) === 'rgba(33ccffee) rgba(00ff99ee) 45deg', parser.format(g));
check('single color no angle', parser.format(parser.parse('rgba(595959aa)')) === 'rgba(595959aa)');
check('rgb()', parser.parse('rgb(ff0000)').colors[0].alpha === 1);
check('0xAARRGGBB', eq(parser.toHex(parser.parse('0x80ff0000').colors[0]), 'ff000080'));
check('#rgb', parser.toHex(parser.parse('#f00').colors[0]) === 'ff0000ff');
check('decimal rgba', parser.toHex(parser.parse('rgba(255, 0, 0, 0.5)').colors[0]) === 'ff000080');
check('negative angle', parser.parse('#fff #000 -90deg').angle === 270);
for (const bad of ['', '45deg', 'banana', 'rgba(zz)', 'rgb(12345)'])
    try { parser.parse(bad); check(`reject "${bad}"`, false); } catch (e) { check(`reject "${bad}"`, e instanceof InvalidGradientError); }

// ── Layouts ──────────────────────────────────────────────────────────────
const ws = new WeightedSplit();
const layouts = new Layouts(new Dwindle(), new Master(ws), new Grid(), new Columns(ws), new Monocle());
const area = { x: 0, y: 0, width: 1000, height: 600 };
const params = { masterRatio: 0.5, splits: [], defaultSplit: 0.5, weights: [], masterCount: 1, masterOrientation: 'left', splitWidthMultiplier: 1 };
const cellsOf = (...args) => layouts.arrange(...args).cells;

check('dwindle 1', eq(cellsOf('dwindle', area, 1, params), [area]));
check('dwindle 2 = left | right', eq(cellsOf('dwindle', area, 2, params),
    [{ x: 0, y: 0, width: 500, height: 600 }, { x: 500, y: 0, width: 500, height: 600 }]));
check('dwindle 3 = full left, two stacked right', eq(cellsOf('dwindle', area, 3, params), [
    { x: 0, y: 0, width: 500, height: 600 },
    { x: 500, y: 0, width: 500, height: 300 },
    { x: 500, y: 300, width: 500, height: 300 }]));

const master3 = cellsOf('master', area, 3, { ...params, masterRatio: 0.6 });
check('master 3', eq(master3, [
    { x: 0, y: 0, width: 600, height: 600 },
    { x: 600, y: 0, width: 400, height: 300 },
    { x: 600, y: 300, width: 400, height: 300 }]), JSON.stringify(master3));
const masterRight = cellsOf('master', area, 2, { ...params, masterRatio: 0.6, masterOrientation: 'right' });
check('master right', eq(masterRight, [{ x: 400, y: 0, width: 600, height: 600 }, { x: 0, y: 0, width: 400, height: 600 }]),
    JSON.stringify(masterRight));
const masterTop = cellsOf('master', area, 3, { ...params, masterOrientation: 'top' });
check('master top', masterTop[0].width === 1000 && masterTop[0].height === 300 && masterTop[1].width === 500);
const center = cellsOf('master', area, 3, { ...params, masterOrientation: 'center' });
check('master center', center[0].x === 250 && center[0].width === 500 && center[1].x === 750 && center[2].x === 0,
    JSON.stringify(center));
check('master only masters', eq(cellsOf('master', area, 1, params), [area]));

const grid5 = cellsOf('grid', area, 5, params);
check('grid 5 count', grid5.length === 5);
check('grid 5 last row fills', grid5[3].width === 500 && grid5[4].x === 500, JSON.stringify(grid5));
check('columns', eq(cellsOf('columns', area, 4, params).map(c => c.width), [250, 250, 250, 250]));
check('monocle', cellsOf('monocle', area, 3, params).every(c => eq(c, area)));
check('next layout', layouts.next('monocle', ['dwindle', 'master', 'grid', 'columns', 'monocle']) === 'dwindle');

for (const name of ['dwindle', 'master', 'grid', 'columns']) {
    for (let n = 1; n <= 9; n++) {
        const cells = cellsOf(name, area, n, { ...params, masterCount: 2 });
        const total = cells.reduce((sum, c) => sum + c.width * c.height, 0);
        check(`${name} ${n} covers area`, cells.length === n && total === 1000 * 600, `${total}`);
    }
}

// Windows with a minimum size borrow from the cells that share their splits.
{
    const minimums = [{ width: 100, height: 100 }, { width: 580, height: 360 }, { width: 180, height: 130 }];
    const expected = [
        { x: 0, y: 0, width: 420, height: 600 },
        { x: 420, y: 0, width: 580, height: 360 },
        { x: 420, y: 360, width: 580, height: 240 },
    ];
    for (const name of ['dwindle', 'master'])
        check(`${name} gives space to a taller and wider window on the right`,
            eq(cellsOf(name, area, 3, { ...params, minimums }), expected));

    const alternate = layouts.arrange('dwindle', area, 3, {
        ...params, minimums: [{ width: 100, height: 100 }, { width: 310, height: 350 }, { width: 290, height: 350 }],
    });
    check('dwindle turns the inner split when two tall windows cannot stack',
        eq(alternate.boundaries.map(line => line.axis), ['x', 'x'])
        && eq(alternate.cells.map(cell => cell.width), [400, 310, 290]));

    const stacked = layouts.arrange('dwindle', area, 2, {
        ...params, minimums: [{ width: 700, height: 250 }, { width: 700, height: 250 }],
    });
    check('dwindle stacks windows whose minimum widths cannot fit side by side', stacked.boundaries[0].axis === 'y');

    const fallback = layouts.arrange('dwindle', area, 4, {
        ...params, minimums: Array.from({ length: 4 }, () => ({ width: 490, height: 290 })),
    });
    check('dwindle can fit four large windows in a temporary grid',
        eq(fallback.cells, cellsOf('grid', area, 4, params))
        && fallback.boundaries.every(boundary => boundary.target.kind === 'grid'));

    const impossible = { ...params, minimums: [{ width: 1000, height: 600 }, { width: 1000, height: 600 }] };
    check('dwindle retains valid cells when no tested arrangement can fit the minima',
        eq(cellsOf('dwindle', area, 2, impossible), cellsOf('dwindle', area, 2, params)));

    const columns = cellsOf('columns', area, 3, { ...params, minimums: [
        { width: 500, height: 100 }, { width: 200, height: 100 }, { width: 120, height: 100 },
    ] });
    check('columns redistribute spare width while keeping the outer edges aligned',
        columns[0].width === 500 && columns[1].width >= 200 && columns[2].width >= 120
        && columns[2].x + columns[2].width === 1000);

    const grid = cellsOf('grid', area, 3, { ...params, minimums: [
        { width: 720, height: 410 }, { width: 150, height: 100 }, { width: 150, height: 150 },
    ] });
    check('grid redistributes both row height and column width',
        grid[0].width === 720 && grid[0].height === 410 && grid[2].y === 410 && grid[2].height === 190);
}

// ── Boundaries + resizing ────────────────────────────────────────────────
const resizer = new BoundaryResizer();
{
    // Dwindle, 2 windows: drag the middle line from 500 to 700.
    const group = { windows: [1, 2], masterRatio: 0.5, splits: [], weights: [] };
    const p = () => ({ ...params, splits: group.splits, weights: group.weights, masterRatio: group.masterRatio });
    const [line] = layouts.arrange('dwindle', area, 2, p()).boundaries;
    check('dwindle boundary', line.axis === 'x' && line.position === 500 && eq(line.before, [0]) && eq(line.after, [1]));
    resizer.moveTo(group, line, 700);
    const cells = cellsOf('dwindle', area, 2, p());
    check('dwindle drag resizes both', cells[0].width === 700 && cells[1].x === 700 && cells[1].width === 300, JSON.stringify(cells));
    // Dwindle, 3 windows: the horizontal line on the right only moves windows 1 and 2.
    const three = layouts.arrange('dwindle', area, 3, p()).boundaries.find(b => b.axis === 'y');
    resizer.moveTo(group, three, 150);
    const c3 = cellsOf('dwindle', area, 3, p());
    check('dwindle inner drag', c3[0].width === 700 && c3[1].height === 150 && c3[2].y === 150, JSON.stringify(c3));
}
{
    // Master left, stack of 3: master edge and a stack line.
    const group = { windows: [1, 2, 3, 4], masterRatio: 0.5, splits: [], weights: [] };
    const p = () => ({ ...params, splits: group.splits, weights: group.weights, masterRatio: group.masterRatio });
    const bounds = layouts.arrange('master', area, 4, p()).boundaries;
    const edge = bounds.find(b => b.target.kind === 'master');
    resizer.moveTo(group, edge, 400);
    check('master edge drag', Math.abs(group.masterRatio - 0.4) < 1e-9);
    const stackLine = layouts.arrange('master', area, 4, p()).boundaries.find(b => b.target.kind === 'weights' && b.before[0] === 1);
    resizer.moveTo(group, stackLine, 100);
    const c = cellsOf('master', area, 4, p());
    check('stack drag only touches neighbors', c[1].height === 100 && c[2].y === 100 && c[3].height === 200, JSON.stringify(c));
    // Right orientation maps the other way.
    const g2 = { windows: [1, 2], masterRatio: 0.5, splits: [], weights: [] };
    const right = layouts.arrange('master', area, 2, { ...params, masterOrientation: 'right' }).boundaries[0];
    resizer.moveTo(g2, right, 300);
    check('master right drag', Math.abs(g2.masterRatio - 0.7) < 1e-9, String(g2.masterRatio));
    resizer.moveTo(g2, right, -5000);
    check('ratio clamped', g2.masterRatio <= 0.95);
}
{
    const group = { windows: [1, 2, 3], masterRatio: 0.5, splits: [], weights: [] };
    const line = layouts.arrange('columns', area, 3, params).boundaries[0];
    resizer.moveTo(group, line, 500);
    const c = cellsOf('columns', area, 3, { ...params, weights: group.weights });
    check('columns drag', c[0].width === 500 && c[2].width === 333, JSON.stringify(c.map(x => x.width)));
}

// ── Grid resizing (the scenarios described by the user; windows numbered from 1) ──
{
    const find = (bounds, fn) => bounds.find(fn);
    // 3 windows: [1, 2] on top, [3] across the bottom.
    const group = { windows: [1, 2, 3], masterRatio: 0.5, splits: [], weights: [], grid: null };
    const p = () => ({ ...params, grid: group.grid });
    let bounds = layouts.arrange('grid', area, 3, p()).boundaries;
    const rowLine = find(bounds, b => b.axis === 'y');
    check('grid3: bottom line spans the whole row', eq(rowLine.before, [0, 1]) && eq(rowLine.after, [2]));
    resizer.moveTo(group, rowLine, 200);            // grow window 3 vertically
    let c = cellsOf('grid', area, 3, p());
    check('grid3: 3 taller, 1 and 2 shorter', c[0].height === 200 && c[1].height === 200 && c[2].y === 200 && c[2].height === 400, JSON.stringify(c));
    resizer.moveTo(group, find(layouts.arrange('grid', area, 3, p()).boundaries, b => b.axis === 'y'), 400);   // shrink 3
    c = cellsOf('grid', area, 3, p());
    check('grid3: 3 shorter, 1 and 2 taller', c[0].height === 400 && c[2].y === 400 && c[2].height === 200, JSON.stringify(c));
    resizer.moveTo(group, find(layouts.arrange('grid', area, 3, p()).boundaries, b => b.axis === 'x'), 300);   // widen 2
    c = cellsOf('grid', area, 3, p());
    check('grid3: 2 wider, 1 narrower, 3 untouched', c[0].width === 300 && c[1].x === 300 && c[1].width === 700 && c[2].width === 1000, JSON.stringify(c));
}
{
    // 4 windows: a full 2×2 grid.
    const group = { windows: [1, 2, 3, 4], masterRatio: 0.5, splits: [], weights: [], grid: null };
    const p = () => ({ ...params, grid: group.grid });
    let bounds = layouts.arrange('grid', area, 4, p()).boundaries;
    const leftColumnLine = bounds.find(b => b.axis === 'y' && eq(b.before, [0]) && eq(b.after, [2]));
    check('grid4: each column has its own horizontal line', !!leftColumnLine && bounds.filter(b => b.axis === 'y').length === 2);
    const switched = resizer.moveTo(group, leftColumnLine, 200);   // grow window 3 vertically
    let c = cellsOf('grid', area, 4, p());
    check('grid4: 3 taller and 1 shorter; 2 and 4 unchanged', switched && c[0].height === 200 && c[2].y === 200
        && c[1].height === 300 && c[3].y === 300 && c[3].height === 300, JSON.stringify(c));
    bounds = layouts.arrange('grid', area, 4, p()).boundaries;
    const topRowLine = bounds.find(b => b.axis === 'x' && eq(b.before, [0]) && eq(b.after, [1]));
    const back = resizer.moveTo(group, topRowLine, 700);           // widen window 1
    c = cellsOf('grid', area, 4, p());
    check('grid4: rows realign (3 back to its place)', back && c[2].y === 300 && c[2].height === 300 && c[0].height === 300, JSON.stringify(c));
    check('grid4: 1 wider, 2 narrower; 3 and 4 keep their widths', c[0].width === 700 && c[1].x === 700 && c[1].width === 300
        && c[2].width === 500 && c[3].x === 500, JSON.stringify(c));
    check('grid4: covers the area', c.reduce((sum, r) => sum + r.width * r.height, 0) === 1000 * 600);
}
{
    // A grid made for another window count starts even again.
    const group = { windows: [1, 2, 3, 4, 5], masterRatio: 0.5, splits: [], weights: [], grid: null };
    resizer.moveTo(group, layouts.arrange('grid', area, 4, { ...params, grid: null }).boundaries[0], 100);
    const c = cellsOf('grid', area, 5, { ...params, grid: group.grid });
    check('grid: stale state ignored for a new count', Math.abs(c[0].width - c[1].width) <= 1 && Math.abs(c[0].width - c[2].width) <= 1, JSON.stringify(c));
}

// ── GapApplier ───────────────────────────────────────────────────────────
const gaps = new GapApplier();
const work = { x: 0, y: 32, width: 1920, height: 1048 };
const inner = 10, outer = 20, border = 3;
const laid = cellsOf('dwindle', gaps.layoutArea(work, outer, inner), 2, params)
    .map(cell => gaps.windowRect(cell, inner, border));
check('outer gap left', laid[0].x - border === work.x + outer, JSON.stringify(laid));
check('outer gap top', laid[0].y - border === work.y + outer);
check('outer gap right', work.x + work.width - (laid[1].x + laid[1].width + border) === outer);
check('inner gap between borders', (laid[1].x - border) - (laid[0].x + laid[0].width + border) === inner,
    JSON.stringify(laid));
const odd = cellsOf('columns', gaps.layoutArea(work, 0, 7), 2, params).map(c => gaps.windowRect(c, 7, 0));
const back = gaps.cellRect(gaps.windowRect({ x: 10, y: 20, width: 300, height: 200 }, 7, 3), 7, 3);
check('cellRect inverts windowRect', eq(back, { x: 10, y: 20, width: 300, height: 200 }), JSON.stringify(back));
check('odd inner gap exact', odd[1].x - (odd[0].x + odd[0].width) === 7 && odd[0].x === 0 && odd[1].x + odd[1].width === 1920);

// ── NeighborFinder ───────────────────────────────────────────────────────
const finder = new NeighborFinder();
const cells = cellsOf('dwindle', area, 3, params).map((rect, i) => ({ item: i, rect }));
check('right of 0', finder.find(cells[0].rect, cells.filter(c => c.item !== 0), 'right') !== null);
check('down from 1 is 2', finder.find(cells[1].rect, cells.filter(c => c.item !== 1), 'down') === 2);
check('left from 2 is 0', finder.find(cells[2].rect, cells.filter(c => c.item !== 2), 'left') === 0);
check('nothing left of 0', finder.find(cells[0].rect, cells.filter(c => c.item !== 0), 'left') === null);

// ── BorderPainter ────────────────────────────────────────────────────────
const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 100, 80);
const cr = new Cairo.Context(surface);
new BorderPainter().paint(cr, {
    width: 100, height: 80, thickness: 4,
    radii: { topLeft: 10, topRight: 0, bottomRight: 10, bottomLeft: 10 },
    gradient: parser.parse('rgba(ff0000ff) rgba(0000ffff) 0deg'), angleOffset: 0,
});
cr.$dispose();
surface.flush();
const pixels = surface.getData?.();
if (pixels) {
    const px = (x, y) => { const i = (y * 100 + x) * 4; return { b: pixels[i], g: pixels[i + 1], r: pixels[i + 2], a: pixels[i + 3] }; };
    check('ring painted on left edge', px(1, 40).a === 255 && px(1, 40).r > 200, JSON.stringify(px(1, 40)));
    check('ring right edge is blue', px(98, 40).b > 200, JSON.stringify(px(98, 40)));
    check('inside left transparent', px(50, 40).a === 0, JSON.stringify(px(50, 40)));
    check('outer corner transparent', px(0, 0).a === 0, JSON.stringify(px(0, 0)));
} else {
    const file = `${System.programPath.replace(/run\.js$/, '')}../build/border-test.png`;
    surface.writeToPNG(file);
    print(`(no getData in this GJS; border painted to ${file})`);
}

print(`${passed} passed, ${failures} failed`);
System.exit(failures === 0 ? 0 : 1);
