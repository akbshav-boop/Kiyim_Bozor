import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const API_URL = "https://fakestoreapi.com/products";
const SIZES = ["S", "M", "L", "XL"];
const CAT_RU = {
    all: "Все",
    "men's clothing": "Мужская одежда",
    "women's clothing": "Женская одежда",
    jewelery: "Украшения",
    electronics: "Электроника",
};

const $ = (id) => document.getElementById(id);
const els = {
    grid: $("grid"), loader: $("loader"), status: $("status"), cats: $("categories"),
    search: $("search"), sort: $("sort"), min: $("min"), max: $("max"), onlyFav: $("only-fav"),
    favToggle: $("fav-toggle"), favCount: $("fav-count"), cartOpen: $("cart-open"),
    cartCount: $("cart-count"), cartSection: $("cart-section"),
    cartItems: $("cart-items"), cartTotal: $("cart-total"), checkout: $("checkout"),
    modal: $("modal"), modalInfo: $("modal-info"), modalClose: $("modal-close"),
    spin: $("spin-toggle"), toast: $("toast"), viewer: $("viewer"),
    pay: $("pay"), payClose: $("pay-close"), phone: $("phone"), volBtn: $("vol-up"),
    payAmount: $("pay-amount"), delivery: $("delivery"), deliveryTitle: $("delivery-title"),
    deliveryStatus: $("delivery-status"), road: $("road"), payDone: $("pay-done"),
};

const load = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

const state = {
    products: [],
    category: "all",
    search: "",
    min: null,
    max: null,
    sort: "default",
    onlyFav: false,
    fav: load("kb_fav", []),
    cart: load("kb_cart", []),
    current: null,
    size: "M",
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const fmt = (n) => `$${Number(n).toFixed(2)}`;
const isFav = (id) => state.fav.includes(id);
const findProduct = (id) => state.products.find((p) => p.id === id);

function save() {
    localStorage.setItem("kb_fav", JSON.stringify(state.fav));
    localStorage.setItem("kb_cart", JSON.stringify(state.cart));
}

function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => els.toast.classList.remove("show"), 1800);
}

/* ---------- Каталог, фильтры, сортировка ---------- */

function renderCategories() {
    const cats = ["all", ...new Set(state.products.map((p) => p.category))];
    els.cats.innerHTML = cats.map((c) => `
        <button class="chip ${c === state.category ? "active" : ""}" data-cat="${esc(c)}">
            ${esc(CAT_RU[c] || c)}
        </button>`).join("");
}

function visibleProducts() {
    const q = state.search.trim().toLowerCase();
    const sorters = {
        "price-asc": (a, b) => a.price - b.price,
        "price-desc": (a, b) => b.price - a.price,
        "rating-desc": (a, b) => b.rating.rate - a.rating.rate,
        name: (a, b) => a.title.localeCompare(b.title),
    };
    const list = state.products.filter((p) =>
        (state.category === "all" || p.category === state.category) &&
        (!q || p.title.toLowerCase().includes(q)) &&
        (state.min === null || p.price >= state.min) &&
        (state.max === null || p.price <= state.max) &&
        (!state.onlyFav || isFav(p.id))
    );
    if (sorters[state.sort]) list.sort(sorters[state.sort]);
    return list;
}

function renderGrid() {
    const list = visibleProducts();
    els.status.textContent = list.length ? `Найдено товаров: ${list.length}` : "Ничего не найдено. Измените фильтры.";
    els.grid.innerHTML = list.map((p, i) => `
        <article class="card" style="animation-delay:${Math.min(i, 12) * 60}ms" data-id="${p.id}">
            <button class="fav ${isFav(p.id) ? "on" : ""}" data-fav="${p.id}" aria-label="В избранное">♥</button>
            <div class="card-img"><img src="${esc(p.image)}" alt="" loading="lazy"></div>
            <div class="card-body">
                <span class="badge">${esc(CAT_RU[p.category] || p.category)}</span>
                <h3>${esc(p.title)}</h3>
                <div class="card-meta">
                    <span class="price">${fmt(p.price)}</span>
                    <span class="rating">★ ${p.rating.rate}</span>
                </div>
                <span class="view3d">Открыть и покрутить →</span>
            </div>
        </article>`).join("");
    updateCounters();
}

function updateCounters() {
    els.favCount.textContent = state.fav.length;
    els.cartCount.textContent = state.cart.reduce((s, i) => s + i.qty, 0);
}

function toggleFav(id) {
    state.fav = isFav(id) ? state.fav.filter((x) => x !== id) : [...state.fav, id];
    save();
    renderGrid();
    if (state.current && state.current.id === id) renderModalInfo();
    toast(isFav(id) ? "Добавлено в избранное ♥" : "Убрано из избранного");
}

/* ---------- 3D сцена ---------- */

let renderer, scene, camera, controls, currentModel;

function initViewer() {
    if (renderer) return true;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
        els.viewer.innerHTML = `<p class="no3d">3D недоступно в этом браузере</p>`;
        return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    els.viewer.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0.6, 5.6);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 2.5;
    controls.maxDistance = 8;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 2;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7c5cff, 2);
    rim.position.set(-4, 2, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0x22d3ee, 0.8);
    fill.position.set(4, -1, 2);
    scene.add(fill);

    const floor = new THREE.Mesh(
        new THREE.CircleGeometry(3, 64),
        new THREE.ShadowMaterial({ opacity: 0.4 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.6;
    floor.receiveShadow = true;
    scene.add(floor);

    const resize = () => {
        const w = els.viewer.clientWidth, h = els.viewer.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(els.viewer);

    const loop = () => {
        controls.update();
        renderer.render(scene, camera);
        requestAnimationFrame(loop);
    };
    loop();
    return true;
}

/* ---------- Геометрия и материалы ---------- */

const textureLoader = new THREE.TextureLoader();
textureLoader.crossOrigin = "anonymous";

function photoMaterial(url, side = THREE.FrontSide) {
    const tex = textureLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.02, side });
}

const mesh = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
};

// проекция фото на плоскость XY: картинка ложится на лицевую сторону
function planarUV(geo) {
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
        uv[i * 2 + 1] = (pos.getY(i) - min.y) / (max.y - min.y);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geo;
}

// силуэт одежды: "long" — рукава до низа, "short" — короткие, "none" — без рукавов
function garmentGeo(sleeve) {
    const right =
        sleeve === "long"
            ? [[0.42, 1.0], [0.95, 0.9], [1.3, -0.8], [1.0, -0.9], [0.72, 0.3], [0.68, -1.05]]
            : sleeve === "short"
            ? [[0.42, 1.0], [0.95, 0.85], [1.2, 0.45], [0.8, 0.25], [0.68, -1.05]]
            : [[0.42, 1.0], [0.68, -1.05]];
    const left = right.slice().reverse().map(([x, y]) => [-x, y]);
    const shape = new THREE.Shape([...right, ...left].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 3, curveSegments: 3,
    });
    geo.center();
    return planarUV(geo);
}

/* ---------- Палитра товара ---------- */

function palette(color) {
    return {
        base: new THREE.MeshStandardMaterial({ color, roughness: 0.7 }),
        dark: new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.5), roughness: 0.75 }),
        light: new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.5 }),
        black: new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.35, metalness: 0.15 }),
        leather: new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.6 }),
        steel: new THREE.MeshStandardMaterial({ color: 0xdfe4ec, metalness: 1, roughness: 0.15 }),
        gold: new THREE.MeshStandardMaterial({ color: 0xe0b44d, metalness: 1, roughness: 0.22 }),
        rose: new THREE.MeshStandardMaterial({ color: 0xd9a08f, metalness: 1, roughness: 0.25 }),
        gem: new THREE.MeshPhysicalMaterial({ color: 0xe8f7ff, metalness: 0, roughness: 0.05, transmission: 0.2, thickness: 0.4, ior: 2.2, clearcoat: 1 }),
        blue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }),
        red: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }),
    };
}

const G = () => new THREE.Group();

// добавляет меш в группу и возвращает его
const P = (g, geo, mat, pos, rot, scale) => {
    const m = mesh(geo, mat, pos, rot, scale);
    g.add(m);
    return m;
};

/* ---------- Одежда ---------- */

// футболка / лонгслив / куртка: фото на передней стороне, ткань по бокам
function garment(M, sleeve, { sx = 1, sy = 1, collar = 1.0, color = null } = {}) {
    const g = G();
    const body = mesh(garmentGeo(sleeve), [M.photo, M.base], [0, 0, 0], [0, 0, 0], [sx, sy, 1]);
    g.add(body);
    if (collar) P(g, new THREE.TorusGeometry(0.24 * sx, 0.055, 14, 40), M.dark, [0, collar * sy, 0.06], [Math.PI / 2, 0, 0]);
    return { g, body };
}

const SIZE_PHOTO = (M) => M.photo;

const RECIPES = {
    // 1. Рюкзак Fjallraven: корпус, клапан, кожаная нашивка-лиса, ручка, лямки
    1(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(1.5, 1.75, 0.6), [M.base, M.base, M.base, M.base, M.photo, M.base], [0, -0.15, 0]);
        P(g, new THREE.BoxGeometry(1.56, 0.75, 0.7), M.dark, [0, 0.62, 0.03]);
        P(g, new THREE.BoxGeometry(0.4, 0.28, 0.04), M.leather, [0, 0.42, 0.4]);
        P(g, new THREE.TorusGeometry(0.32, 0.055, 12, 24, Math.PI), M.dark, [0, 1.15, 0]);
        P(g, new THREE.BoxGeometry(0.16, 1.2, 0.08), M.black, [-0.42, -0.6, 0.34]);
        P(g, new THREE.BoxGeometry(0.16, 1.2, 0.08), M.black, [0.42, -0.6, 0.34]);
        P(g, new THREE.BoxGeometry(0.3, 0.07, 0.1), M.steel, [0, 0.2, 0.36]);
        return g;
    },

    // 2. Henley реглан: серо-чёрный, планка с 3 пуговицами
    2(M) {
        const { g } = garment(M, "long", { collar: 0.95 });
        P(g, new THREE.BoxGeometry(0.2, 0.7, 0.04), M.black, [0, 0.52, 0.27]);
        [0.8, 0.55, 0.3].forEach((y) => P(g, new THREE.SphereGeometry(0.04, 10, 10), M.light, [0, y, 0.3]));
        return g;
    },

    // 3. Бежевая куртка-стойка: молния, два кармана с клапанами, погоны
    3(M) {
        const { g } = garment(M, "long", { sx: 1.1, sy: 1.22, collar: 0 });
        P(g, new THREE.CylinderGeometry(0.3, 0.3, 0.25, 24, 1, false, 0, Math.PI), M.dark, [0, 1.3, 0.08], [Math.PI / 2, 0, Math.PI]);
        P(g, new THREE.BoxGeometry(0.03, 2.5, 0.03), M.steel, [0, 0.05, 0.27]);
        P(g, new THREE.BoxGeometry(0.5, 0.45, 0.06), M.dark, [-0.42, -0.65, 0.3]);
        P(g, new THREE.BoxGeometry(0.5, 0.45, 0.06), M.dark, [0.42, -0.65, 0.3]);
        P(g, new THREE.BoxGeometry(0.4, 0.14, 0.05), M.dark, [-0.42, 0.3, 0.3]);
        P(g, new THREE.BoxGeometry(0.4, 0.14, 0.05), M.dark, [0.42, 0.3, 0.3]);
        P(g, new THREE.BoxGeometry(0.35, 0.12, 0.08), M.black, [-1.05, 1.0, 0]);
        P(g, new THREE.BoxGeometry(0.35, 0.12, 0.08), M.black, [1.05, 1.0, 0]);
        return g;
    },

    // 4. Slim Fit лонгслив с V-образным вырезом
    4(M) {
        const { g } = garment(M, "long", { sx: 0.92, sy: 1, collar: 0 });
        P(g, new THREE.TorusGeometry(0.22, 0.05, 12, 32, Math.PI), M.dark, [0, 0.98, 0.1], [0, 0, Math.PI]);
        return g;
    },

    // 5. Браслет-дракон: плетёная цепь, голова дракона с глазом, застёжка
    5(M) {
        const g = G();
        for (let i = 0; i < 46; i++) {
            const a = (i / 46) * Math.PI * 2;
            P(g, new THREE.TorusGeometry(0.12, 0.04, 8, 16), M.steel,
                [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0], [0, 0, a + Math.PI / 2 + (i % 2) * 0.4]);
        }
        P(g, new THREE.TorusGeometry(0.42, 0.12, 14, 40), M.steel, [0, 1.25, 0], [0, 0, 0], [1, 1, 0.6]);
        P(g, new THREE.SphereGeometry(0.22, 20, 20), M.steel, [0, 1.42, 0.1]);
        P(g, new THREE.ConeGeometry(0.14, 0.42, 16), M.steel, [0, 1.8, 0.1], [0, 0, Math.PI / 2 + 0.3]);
        P(g, new THREE.SphereGeometry(0.05, 10, 10), M.gold, [0.1, 1.5, 0.3]);
        P(g, new THREE.SphereGeometry(0.05, 10, 10), M.gold, [-0.1, 1.5, 0.3]);
        return g;
    },

    // 6. Золото Petite Micropave: тонкое кольцо с пави-дорожкой и маленьким камнем
    6(M) {
        const g = G();
        P(g, new THREE.TorusGeometry(0.85, 0.07, 24, 120), M.gold);
        for (let i = 0; i < 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            P(g, new THREE.SphereGeometry(0.04, 10, 10), M.gem, [Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.06]);
        }
        P(g, new THREE.OctahedronGeometry(0.18), M.gem, [0, 0.95, 0.12]);
        return g;
    },

    // 7. Белое золото Princess: кольцо с квадратным камнем на 4 когтях
    7(M) {
        const g = G();
        P(g, new THREE.TorusGeometry(0.85, 0.11, 28, 120), M.steel);
        const stone = P(g, new THREE.BoxGeometry(0.46, 0.46, 0.36), M.gem, [0, 1.08, 0], [0, 0, Math.PI / 4]);
        stone.material = M.gem;
        [[-0.2, 0.2], [0.2, 0.2], [-0.2, 0.0], [0.2, 0.0]].forEach(([x, y]) =>
            P(g, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), M.steel, [x, 1.08 + y * 0.3, 0.14]));
        return g;
    },

    // 8. Туннели Owl (розовое золото): два полых цилиндра с ободками
    8(M) {
        const g = G();
        [-0.85, 0.85].forEach((x) => {
            const tube = new THREE.CylinderGeometry(0.62, 0.62, 0.32, 48, 1, true);
            const mat = M.rose.clone();
            mat.side = THREE.DoubleSide;
            P(g, tube, mat, [x, 0, 0], [Math.PI / 2, 0, 0]);
            P(g, new THREE.TorusGeometry(0.66, 0.07, 16, 48), M.rose, [x, 0, 0.16]);
            P(g, new THREE.TorusGeometry(0.66, 0.07, 16, 48), M.rose, [x, 0, -0.16]);
        });
        return g;
    },

    // 9. WD Elements: портативный HDD, чёрный корпус с фото на лицевой стороне
    9(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(1.7, 2.3, 0.45), [M.black, M.black, M.black, M.black, M.photo, M.black]);
        P(g, new THREE.BoxGeometry(0.3, 0.1, 0.06), M.dark, [0, -1.2, 0.2]);
        return g;
    },

    // 10. SanDisk SSD PLUS: тонкая пластина 2.5" с фото
    10(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(2.4, 1.6, 0.18), [M.black, M.black, M.black, M.black, M.photo, M.black]);
        return g;
    },

    // 11. Silicon Power A55: чёрный SSD с синей подсветкой-сеткой
    11(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(2.4, 1.6, 0.18), [M.black, M.black, M.black, M.black, M.photo, M.black]);
        P(g, new THREE.BoxGeometry(2.42, 0.03, 0.2), M.blue, [0, 0.8, 0]);
        return g;
    },

    // 12. WD Gaming: портативный диск с синей рамкой
    12(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(1.6, 2.2, 0.5), [M.black, M.black, M.black, M.black, M.photo, M.black]);
        P(g, new THREE.BoxGeometry(0.12, 2.25, 0.54), M.blue, [-0.84, 0, 0]);
        P(g, new THREE.BoxGeometry(1.6, 0.12, 0.54), M.blue, [0, -1.14, 0]);
        return g;
    },

    // 13. Acer 21.5": плоский монитор, тонкая рамка, подставка
    13(M) {
        const g = G();
        P(g, new THREE.BoxGeometry(2.7, 1.7, 0.1), M.black, [0, 0.5, 0]);
        P(g, new THREE.PlaneGeometry(2.6, 1.6), M.photo, [0, 0.5, 0.06]);
        P(g, new THREE.BoxGeometry(0.22, 0.9, 0.1), M.black, [0, -0.45, -0.05]);
        P(g, new THREE.CylinderGeometry(0.7, 0.75, 0.06, 48), M.black, [0, -0.9, 0]);
        return g;
    },

    // 14. Samsung 49" изогнутый: дуга экрана с фото и массивная подставка
    14(M) {
        const g = G();
        const r = 3.0;
        const screenMat = photoMaterial(M.url, THREE.DoubleSide);
        P(g, new THREE.CylinderGeometry(r, r, 1.45, 96, 1, true, -0.42, 0.84), screenMat, [0, 0.35, -r]);
        P(g, new THREE.CylinderGeometry(r + 0.05, r + 0.05, 1.55, 96, 1, true, -0.42, 0.84), M.black, [0, 0.35, -r - 0.03]);
        P(g, new THREE.BoxGeometry(0.18, 0.7, 0.12), M.black, [0, -0.55, -0.2]);
        P(g, new THREE.BoxGeometry(1.4, 0.06, 0.45), M.black, [0, -0.92, -0.1]);
        return g;
    },

    // 15. Женская 3-в-1 куртка: фиолетовая, со съёмным флисом и капюшоном
    15(M) {
        const { g } = garment(M, "long", { sx: 0.95, sy: 1.15, collar: 0 });
        P(g, new THREE.TorusGeometry(0.5, 0.2, 16, 40, Math.PI), M.dark, [0, 1.25, -0.1], [0, 0, Math.PI]);
        P(g, new THREE.BoxGeometry(0.03, 2.5, 0.03), M.black, [0, 0, 0.27]);
        P(g, new THREE.BoxGeometry(0.4, 0.14, 0.06), M.dark, [-0.35, 0.2, 0.3]);
        P(g, new THREE.BoxGeometry(0.4, 0.14, 0.06), M.dark, [0.35, 0.2, 0.3]);
        return g;
    },

    // 16. Чёрная кожаная косуха: лацканы, молнии, капюшон
    16(M) {
        const { g } = garment(M, "long", { sx: 0.9, sy: 1.0, collar: 0 });
        P(g, new THREE.TorusGeometry(0.4, 0.14, 14, 36, Math.PI), M.black, [0, 1.12, -0.1], [0, 0, Math.PI]);
        P(g, new THREE.BoxGeometry(0.4, 0.9, 0.08), M.black, [-0.28, 0.3, 0.3], [0, 0, 0.3]);
        P(g, new THREE.BoxGeometry(0.4, 0.9, 0.08), M.black, [0.28, 0.3, 0.3], [0, 0, -0.3]);
        P(g, new THREE.BoxGeometry(0.03, 2.2, 0.03), M.steel, [0, 0.05, 0.27]);
        return g;
    },

    // 17. Синий дождевик: длинный силуэт, пояс-шнур, капюшон
    17(M) {
        const { g } = garment(M, "long", { sx: 0.98, sy: 1.45, collar: 0 });
        P(g, new THREE.TorusGeometry(0.42, 0.13, 14, 36, Math.PI), M.dark, [0, 1.75, -0.1], [0, 0, Math.PI]);
        P(g, new THREE.BoxGeometry(1.5, 0.08, 0.5), M.dark, [0, -0.25, 0.25]);
        P(g, new THREE.BoxGeometry(0.03, 3.0, 0.03), M.steel, [0, 0.0, 0.27]);
        return g;
    },

    // 18. Белый топ «летучая мышь» с короткими рукавами и сборкой по бокам
    18(M) {
        const { g } = garment(M, "short", { sx: 1.05, sy: 0.9, collar: 0.95 });
        [-0.6, -0.45, 0.45, 0.6].forEach((x) =>
            P(g, new THREE.BoxGeometry(0.03, 0.4, 0.04), M.dark, [x, -0.75, 0.25]));
        return g;
    },

    // 19. Красная спортивная футболка V-образная
    19(M) {
        const { g } = garment(M, "short", { collar: 0 });
        P(g, new THREE.TorusGeometry(0.3, 0.06, 14, 32, Math.PI), M.red, [0, 1.0, 0.1], [0, 0, Math.PI]);
        return g;
    },

    // 20. Фиолетовая футболка «be kind» с V-вырезом и принтом
    20(M) {
        const { g } = garment(M, "short", { collar: 0 });
        P(g, new THREE.TorusGeometry(0.3, 0.06, 14, 32, Math.PI), M.dark, [0, 1.0, 0.1], [0, 0, Math.PI]);
        return g;
    },
};

// запасная модель для неизвестных товаров
function fallbackModel(M) {
    const g = G();
    P(g, new THREE.BoxGeometry(1.5, 1.5, 0.5), [M.base, M.base, M.base, M.base, M.photo, M.base]);
    return g;
}

// подгоняет модель под единый размер в окне просмотра и центрирует её
function fit(obj, target = 2.6) {
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    obj.position.sub(center);
    const holder = new THREE.Group();
    holder.add(obj);
    holder.scale.setScalar(target / Math.max(size.x, size.y, size.z));
    return holder;
}

const PALETTE_BY_ID = {
    1: 0x1e3a5f, 2: 0x9ca3af, 3: 0xc8a77a, 4: 0x3b4a63, 5: 0xb8bec9, 6: 0xe0b44d,
    7: 0xdfe4ec, 8: 0xd9a08f, 9: 0x16181d, 10: 0x16181d, 11: 0x16181d, 12: 0x16181d,
    13: 0x16181d, 14: 0x16181d, 15: 0x6d28d9, 16: 0x111111, 17: 0x1e3a5f, 18: 0xf2f3f5,
    19: 0xdc2626, 20: 0x7e22ce,
};

function buildModel(p) {
    const color = new THREE.Color(PALETTE_BY_ID[p.id] ?? 0x8b5cf6);
    const M = palette(color);
    M.url = p.image;
    M.photo = photoMaterial(p.image);

    const recipe = RECIPES[p.id];
    const obj = recipe ? recipe(M) : fallbackModel(M);
    return fit(obj);
}

function showModel(p) {
    if (!initViewer()) return;
    if (currentModel) {
        scene.remove(currentModel);
        currentModel.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
        });
    }
    currentModel = buildModel(p);
    scene.add(currentModel);
    controls.autoRotate = true;
    els.spin.textContent = "⟳ Автоповорот";
}

/* ---------- Окно товара ---------- */

function openProduct(id) {
    const p = findProduct(id);
    if (!p) return;
    state.current = p;
    state.size = "M";
    renderModalInfo();
    showModel(p);
    els.modal.hidden = false;
    document.body.classList.add("no-scroll");
}

function closeModal() {
    els.modal.hidden = true;
    state.current = null;
    document.body.classList.remove("no-scroll");
}

function renderModalInfo() {
    const p = state.current;
    if (!p) return;
    const fav = isFav(p.id);
    els.modalInfo.innerHTML = `
        <span class="badge">${esc(CAT_RU[p.category] || p.category)}</span>
        <h2>${esc(p.title)}</h2>
        <div class="card-meta">
            <span class="price big">${fmt(p.price)}</span>
            <span class="rating">★ ${p.rating.rate} <small>(${p.rating.count} отзывов)</small></span>
        </div>
        <p class="desc">${esc(p.description)}</p>
        <p class="label">Размер</p>
        <div class="sizes">
            ${SIZES.map((s) => `<button class="size ${s === state.size ? "on" : ""}" data-size="${s}">${s}</button>`).join("")}
        </div>
        <div class="modal-actions">
            <button class="btn" data-add="${p.id}">Добавить в корзину</button>
            <button class="btn ghost ${fav ? "on" : ""}" data-fav="${p.id}">${fav ? "♥ В избранном" : "♡ В избранное"}</button>
        </div>`;
}

/* ---------- Корзина (раздел на странице) ---------- */

function cartTotal() {
    return state.cart.reduce((sum, i) => {
        const p = findProduct(i.id);
        return sum + (p ? p.price * i.qty : 0);
    }, 0);
}

function addToCart(id, size) {
    const item = state.cart.find((i) => i.id === id && i.size === size);
    if (item) item.qty++;
    else state.cart.push({ id, size, qty: 1 });
    save();
    updateCounters();
    renderCart();
    toast("Добавлено в корзину ✓");
}

function changeQty(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart.splice(index, 1);
    save();
    updateCounters();
    renderCart();
}

function removeItem(index) {
    state.cart.splice(index, 1);
    save();
    updateCounters();
    renderCart();
}

function renderCart() {
    els.cartItems.innerHTML = state.cart.length
        ? state.cart.map((i, idx) => {
            const p = findProduct(i.id);
            if (!p) return "";
            return `
                <div class="ci">
                    <img src="${esc(p.image)}" alt="">
                    <div class="ci-info">
                        <b>${esc(p.title)}</b>
                        <small>Размер ${i.size}</small>
                        <div class="qty">
                            <button data-q="${idx}" data-d="-1">−</button>
                            <span>${i.qty}</span>
                            <button data-q="${idx}" data-d="1">+</button>
                            <button class="remove" data-rm="${idx}">Удалить</button>
                        </div>
                    </div>
                    <div class="ci-price">${fmt(p.price * i.qty)}</div>
                </div>`;
        }).join("")
        : `<div class="empty">
               <p>Корзина пока пуста</p>
               <a href="#catalog" class="link">Перейти к товарам</a>
           </div>`;
    els.cartTotal.textContent = fmt(cartTotal());
    els.checkout.disabled = !state.cart.length;
}

/* ---------- Оплата и доставка ---------- */

let timers = [];
let payStage = "idle";

const later = (ms, fn) => timers.push(setTimeout(fn, ms));
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

function setPayStage(stage) {
    payStage = stage;
    els.phone.dataset.stage = stage;
}

function openPayment() {
    if (!state.cart.length) return toast("Корзина пуста");
    clearTimers();
    els.payAmount.textContent = fmt(cartTotal());
    els.delivery.hidden = true;
    els.road.classList.remove("run");
    els.payDone.hidden = true;
    setPayStage("idle");
    els.pay.hidden = false;
    document.body.classList.add("no-scroll");
}

function closePayment() {
    clearTimers();
    els.pay.hidden = true;
    document.body.classList.remove("no-scroll");
}

function pressVolume() {
    if (els.pay.hidden || payStage !== "idle") return;
    setPayStage("processing");
    later(1600, () => {
        setPayStage("paid");
        later(1200, startDelivery);
    });
}

function startDelivery() {
    els.delivery.hidden = false;
    const steps = [
        ["Заказ оплачен", "Товар упаковывается"],
        ["Курьер в пути", "Машина уже едет к вам"],
        ["Доставлено ✓", "Спасибо за покупку!"],
    ];
    steps.forEach(([title, status], i) => {
        later(i * 1600, () => {
            els.deliveryTitle.textContent = title;
            els.deliveryStatus.textContent = status;
        });
    });
    later(40, () => els.road.classList.add("run"));
    later(4900, () => { els.payDone.hidden = false; });
}

function finishOrder() {
    state.cart = [];
    save();
    updateCounters();
    renderCart();
    closePayment();
    toast("Заказ оформлен 🎉 (демо)");
}

/* ---------- Загрузка данных ---------- */

async function loadProducts() {
    try {
        const res = await fetch(API_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        state.products = await res.json();
        els.loader.hidden = true;
        renderCategories();
        renderGrid();
        renderCart();
    } catch (err) {
        els.loader.hidden = true;
        els.status.textContent = "Не удалось загрузить товары. Проверьте соединение и обновите страницу.";
        console.error(err);
    }
}

/* ---------- События ---------- */

els.cats.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderCategories();
    renderGrid();
});

els.search.addEventListener("input", (e) => { state.search = e.target.value; renderGrid(); });
els.sort.addEventListener("change", (e) => { state.sort = e.target.value; renderGrid(); });
els.min.addEventListener("input", (e) => { state.min = e.target.value === "" ? null : Number(e.target.value); renderGrid(); });
els.max.addEventListener("input", (e) => { state.max = e.target.value === "" ? null : Number(e.target.value); renderGrid(); });
els.onlyFav.addEventListener("change", (e) => { state.onlyFav = e.target.checked; renderGrid(); });
els.favToggle.addEventListener("click", () => {
    els.onlyFav.checked = !els.onlyFav.checked;
    state.onlyFav = els.onlyFav.checked;
    renderGrid();
});

els.grid.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) { e.stopPropagation(); toggleFav(Number(fav.dataset.fav)); return; }
    const card = e.target.closest(".card");
    if (card) openProduct(Number(card.dataset.id));
});

els.modalInfo.addEventListener("click", (e) => {
    const size = e.target.closest("[data-size]");
    const add = e.target.closest("[data-add]");
    const fav = e.target.closest("[data-fav]");
    if (size) { state.size = size.dataset.size; renderModalInfo(); }
    if (add) addToCart(Number(add.dataset.add), state.size);
    if (fav) toggleFav(Number(fav.dataset.fav));
});

els.spin.addEventListener("click", () => {
    if (!controls) return;
    controls.autoRotate = !controls.autoRotate;
    els.spin.textContent = controls.autoRotate ? "⟳ Автоповорот" : "⏸ Пауза";
});

els.modalClose.addEventListener("click", closeModal);
els.modal.addEventListener("click", (e) => { if (e.target === els.modal) closeModal(); });

els.cartOpen.addEventListener("click", () => {
    els.cartSection.scrollIntoView({ behavior: "smooth" });
});

els.cartItems.addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]");
    const rm = e.target.closest("[data-rm]");
    if (q) changeQty(Number(q.dataset.q), Number(q.dataset.d));
    if (rm) removeItem(Number(rm.dataset.rm));
});

els.checkout.addEventListener("click", openPayment);
els.payClose.addEventListener("click", closePayment);
els.volBtn.addEventListener("click", pressVolume);
els.payDone.addEventListener("click", finishOrder);

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        if (!els.pay.hidden) closePayment();
        else if (!els.modal.hidden) closeModal();
    }
    if (e.key === "ArrowUp" && !els.pay.hidden) pressVolume();
});

renderCart();
updateCounters();
loadProducts();
