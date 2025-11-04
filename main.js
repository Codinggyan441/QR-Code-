
// Utility: cryptographically strong random float in [0,1)
function cryptoRandom() {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] / 0x100000000;
} // Uses Web Crypto for strong randomness. [web:10][web:7][web:16]

// Simple 32-bit FNV-1a for deterministic seeding from a string
function fnv1a32(str) {
    let h = 0x811c9dc5 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
} // Deterministic seed for stable themes. [web:16]

// Seeded PRNG (Mulberry32)
function mulberry32(seed) {
    return function () {
        let t = seed += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
} // Build a repeatable PRNG from seed. [web:16]

// Pick a nice HSL palette and style options from PRNG
function themedOptions(rand) {
    const hue = Math.floor(rand() * 360);
    const hue2 = (hue + 28 + Math.floor(rand() * 40)) % 360;
    const sat = 60 + Math.floor(rand() * 30);      // 60–90
    const light = 48 + Math.floor(rand() * 10);    // 48–58
    const eyeSat = 70 + Math.floor(rand() * 25);   // vivid eyes
    const eyeLight = 30 + Math.floor(rand() * 10);

    const dotStyles = ["dots", "rounded", "classy", "classy-rounded", "square", "extra-rounded"];
    const eyeStyles = ["square", "dots", "extra-rounded"];

    const moduleStyle = dotStyles[Math.floor(rand() * dotStyles.length)];
    const eyeStyle = eyeStyles[Math.floor(rand() * eyeStyles.length)];

    // Two-tone gradient foreground
    const color1 = `hsl(${hue} ${sat}% ${light}%)`;
    const color2 = `hsl(${hue2} ${sat}% ${light}%)`;

    // Dark background contrast
    const bgLight = 8 + Math.floor(rand() * 6); // 8–13%
    const background = `hsl(${(hue + 200) % 360} 30% ${bgLight}%)`;

    return {
        moduleStyle, eyeStyle,
        foreground: { color1, color2 },
        eyeColor: `hsl(${hue} ${eyeSat}% ${eyeLight}%)`,
        background
    };
} // Generates visually pleasing, unique styles. [web:3]

const el = {
    data: document.getElementById('data'),
    size: document.getElementById('size'),
    ec: document.getElementById('ec'),
    unique: document.getElementById('uniqueMode'),
    withLogo: document.getElementById('withLogo'),
    logoUrl: document.getElementById('logoUrl'),
    generate: document.getElementById('generateBtn'),
    downloadPng: document.getElementById('downloadPng'),
    downloadSvg: document.getElementById('downloadSvg'),
    share: document.getElementById('shareBtn'),
    qr: document.getElementById('qr'),
    meta: document.getElementById('meta')
};

let qr = null;
let lastPngBlob = null;

async function generateQR() {
    const value = (el.data.value || '').trim();
    if (!value) {
        el.meta.textContent = 'Enter text or a URL to generate a QR code.';
        el.qr.innerHTML = '';
        qr = null;
        return;
    }

    // Choose PRNG: deterministic (from value) or unique (crypto-random seed)
    let rng;
    let seedInfo;
    if (el.unique.checked) {
        const seed = Math.floor(cryptoRandom() * 0xffffffff) >>> 0;
        rng = mulberry32(seed);
        seedInfo = `unique seed ${seed.toString(16)}`;
    } else {
        const seed = fnv1a32(value);
        rng = mulberry32(seed);
        seedInfo = `deterministic seed ${seed.toString(16)}`;
    } // Deterministic vs crypto-random selection. [web:10][web:7][web:16]

    const t = themedOptions(rng); // Style theme. [web:3]

    const size = parseInt(el.size.value, 10) || 320;
    const ecLevel = el.ec.value; // L/M/Q/H per library mapping. [web:3]

    const logoEnabled = el.withLogo.checked && el.logoUrl.value.trim().length > 0;
    const logoImage = logoEnabled ? el.logoUrl.value.trim() : null;

    // Clean previous
    el.qr.innerHTML = '';
    if (qr && qr._canvas) { try { qr._canvas.getContext && qr._canvas.getContext('2d')?.clearRect(0, 0, size, size); } catch (e) { } }

    qr = new QRCodeStyling({
        width: size,
        height: size,
        data: value,
        type: 'svg',
        margin: 12,
        qrOptions: {
            errorCorrectionLevel: ecLevel
        },
        image: logoImage || undefined,
        imageOptions: {
            crossOrigin: 'anonymous',
            margin: 0,
            imageSize: 0.20, // 20% of QR size
            hideBackgroundDots: false
        },
        dotsOptions: {
            type: t.moduleStyle,
            color: t.foreground.color1,
            gradient: {
                type: 'linear',
                rotation: Math.PI * (0.2 + 0.6 * rng()),
                colorStops: [
                    { offset: 0, color: t.foreground.color1 },
                    { offset: 1, color: t.foreground.color2 }
                ]
            }
        },
        cornersSquareOptions: {
            type: t.eyeStyle,
            color: t.eyeColor
        },
        backgroundOptions: {
            color: t.background
        }
    }); // Styled QR with logo and gradient. [web:3]

    qr.append(el.qr);

    el.meta.textContent = `Size ${size}px • EC ${ecLevel} • ${seedInfo}`;
    lastPngBlob = null; // reset cache
}

async function downloadPng() {
    if (!qr) return;
    const name = 'qr-unique.png';
    const blob = await qr.getRawData('png');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
    lastPngBlob = blob;
} // PNG export via library API. [web:3]

async function downloadSvg() {
    if (!qr) return;
    const name = 'qr-unique.svg';
    const blob = await qr.getRawData('svg');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
} // SVG export via library API. [web:3]

async function shareNative() {
    if (!qr || !navigator.share || !navigator.canShare) return alert('Web Share not supported on this device.');
    const blob = lastPngBlob || await qr.getRawData('png');
    lastPngBlob = blob;
    const file = new File([blob], 'qr.png', { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'QR', text: 'Scan me' });
    } else {
        alert('Sharing files not supported here.');
    }
} // Web Share flow for mobile convenience. [web:4]

// Wire up
el.generate.addEventListener('click', generateQR);
el.downloadPng.addEventListener('click', downloadPng);
el.downloadSvg.addEventListener('click', downloadSvg);
el.share.addEventListener('click', shareNative);

// Enter to generate
el.data.addEventListener('keydown', e => { if (e.key === 'Enter') generateQR(); });

// Sensible defaults for demo
el.data.value = 'https://your-website.com/landing';
el.logoUrl.value = '';
generateQR();
