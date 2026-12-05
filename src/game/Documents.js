import * as THREE from 'three';
import { formatDate } from '../core/utils.js';
import { maxTestAge } from './RuleEngine.js';

const DOC_META = {
  id: { title: 'doc.id.title', subtitle: 'doc.id.subtitle', footer: 'doc.footer.id', color: '#2f4a6b', code: 'DNI' },
  cert: { title: 'doc.cert.title', subtitle: 'doc.cert.subtitle', footer: 'doc.footer.cert', color: '#2f6b45', code: 'CS' },
  permit: { title: 'doc.permit.title', subtitle: 'doc.permit.subtitle', footer: 'doc.footer.permit', color: '#6b4a2f', code: 'PC' },
  test: { title: 'doc.test.title', subtitle: 'doc.test.subtitle', footer: 'doc.footer.test', color: '#6b2f4a', code: 'TS' }
};

export function buildDocuments(traveler, day, locale) {
  const t = (key, vars) => locale.t(key, vars);
  const origin = t(`origin.${traveler.originId}`);
  const motive = t(`motive.${traveler.motive}`);
  const destination = t(`dest.${traveler.destinationId}`);
  const permit = traveler.permit === 'special' ? t('doc.special') : t('doc.general');
  const health = traveler.symptoms ? t('health.symptoms') : t('health.noSymptoms');
  const result = traveler.testResult === 'positive' ? t('doc.testPos') : t('doc.testNeg');
  const testDate = formatDate(Math.max(1, day - traveler.testDays));
  const fileNo = String(Number(traveler.dni) + 1700).slice(-8);
  const testAge = traveler.testDays === 0 ? t('field.daysAgo') + ': 0' : t('field.daysAgo') + `: ${traveler.testDays}`;

  return [
    {
      ...DOC_META.id,
      id: 'id',
      titleText: t(DOC_META.id.title),
      subtitleText: t(DOC_META.id.subtitle),
      fileNo,
      fields: [
        { key: 'name', label: t('field.name'), value: traveler.name },
        { key: 'dni', label: t('field.dni'), value: traveler.dni },
        { key: 'age', label: t('field.age'), value: `${traveler.age}` },
        { key: 'expiry', label: t('field.expiry'), value: formatDate(1, traveler.idExpiry) },
        { key: 'origin', label: t('field.origin'), value: origin }
      ],
      photo: true,
      barcodeSeed: Number(traveler.dni.slice(-4))
    },
    {
      ...DOC_META.cert,
      id: 'cert',
      titleText: t(DOC_META.cert.title),
      subtitleText: t(DOC_META.cert.subtitle),
      fileNo: String(Number(fileNo) + 31).slice(-8),
      fields: [
        { key: 'name', label: t('field.name'), value: traveler.name },
        { key: 'dni', label: t('field.dni'), value: traveler.certDni },
        { key: 'age', label: t('field.age'), value: `${traveler.certAge}` },
        { key: 'origin', label: t('field.origin'), value: origin },
        { key: 'declaredHealth', label: t('field.declaredHealth'), value: health },
        { key: 'temperature', label: t('field.temperature'), value: `${traveler.temp} °C` }
      ],
      signature: true,
      barcodeSeed: Number(traveler.dni.slice(-3)) + 3
    },
    {
      ...DOC_META.permit,
      id: 'permit',
      titleText: t(DOC_META.permit.title),
      subtitleText: t(DOC_META.permit.subtitle),
      fileNo: String(Number(fileNo) + 77).slice(-8),
      fields: [
        { key: 'name', label: t('field.name'), value: traveler.name },
        { key: 'permitType', label: t('field.permitType'), value: permit, strong: traveler.permit === 'general' },
        { key: 'motive', label: t('field.motive'), value: motive },
        { key: 'destination', label: t('field.destination'), value: destination },
        { key: 'date', label: t('field.date'), value: formatDate(day) }
      ],
      barcodeSeed: Number(traveler.dni.slice(-2)) + 11
    },
    {
      ...DOC_META.test,
      id: 'test',
      titleText: t(DOC_META.test.title),
      subtitleText: t(DOC_META.test.subtitle),
      fileNo: String(Number(fileNo) + 99).slice(-8),
      fields: [
        { key: 'name', label: t('field.name'), value: traveler.name },
        { key: 'dni', label: t('field.dni'), value: traveler.dni },
        { key: 'result', label: t('field.result'), value: result, strong: traveler.testResult === 'positive' },
        { key: 'date', label: t('field.date'), value: testDate },
        { key: 'daysAgo', label: t('field.daysAgo'), value: `${traveler.testDays} / ${maxTestAge(day)}` }
      ],
      barcodeSeed: Number(traveler.dni.slice(-1)) + 23
    }
  ];
}

export function documentPlainText(doc) {
  return doc.fields.map((f) => `${f.label}: ${f.value}`).join('\n');
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function makeDocumentTexture(doc, locale, width = 640, height = 440) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const pad = 34;

  // aged paper
  g.fillStyle = '#ded7b8';
  g.fillRect(0, 0, width, height);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},0,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * width, Math.random() * height, 2, 2);
  }
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(120,90,40,${Math.random() * 0.035})`;
    g.beginPath();
    g.arc(Math.random() * width, Math.random() * height, 20 + Math.random() * 70, 0, 7);
    g.fill();
  }

  // header
  g.fillStyle = doc.color;
  g.fillRect(0, 0, width, 74);
  g.fillStyle = 'rgba(255,255,255,.12)';
  g.fillRect(0, 0, width, 4);
  g.fillStyle = '#f4eed8';
  g.font = 'bold 27px "Special Elite", "Courier New", monospace';
  g.fillText(doc.titleText.slice(0, 46), pad, 40);
  g.font = '14px "IBM Plex Mono", monospace';
  g.globalAlpha = 0.85;
  g.fillText(doc.subtitleText, pad, 61);
  g.globalAlpha = 1;
  g.fillStyle = '#1b1b14';
  g.font = 'bold 13px "IBM Plex Mono", monospace';
  g.textAlign = 'right';
  g.fillText(locale.t('doc.fileNo', { n: doc.fileNo }), width - pad, 40);
  g.textAlign = 'left';

  // watermark
  g.save();
  g.translate(width / 2, height / 2);
  g.rotate(-0.18);
  g.fillStyle = 'rgba(80,90,70,.055)';
  g.font = 'bold 44px "Special Elite", monospace';
  g.textAlign = 'center';
  g.fillText(locale.t('doc.watermark'), 0, 0);
  g.restore();

  // fields
  let y = 112;
  const photo = doc.photo;
  const fieldX = pad + (photo ? 128 : 0);
  const maxWidth = width - fieldX - pad - 24;
  g.font = '12px "IBM Plex Mono", monospace';
  for (const field of doc.fields) {
    g.fillStyle = '#6d6548';
    g.fillText(field.label.toUpperCase(), fieldX, y);
    g.fillStyle = field.strong ? '#8a1c1c' : '#181811';
    g.font = 'bold 18px "Special Elite", "Courier New", monospace';
    const lines = wrapText(g, field.value, maxWidth);
    lines.slice(0, 2).forEach((line, idx) => {
      g.fillText(line, fieldX, y + 23 + idx * 22);
    });
    y += 25 + Math.max(1, Math.min(2, lines.length)) * 22;
    g.strokeStyle = 'rgba(80,70,45,.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(fieldX, y - 8);
    g.lineTo(width - pad - 20, y - 8);
    g.stroke();
    g.font = '12px "IBM Plex Mono", monospace';
    if (y > height - 105) break;
  }

  // ID photo
  if (photo) {
    const px = pad;
    const py = 102;
    g.fillStyle = '#b9b29a';
    g.fillRect(px, py, 98, 122);
    g.fillStyle = '#8f8979';
    g.beginPath();
    g.arc(px + 49, py + 48, 25, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(px + 49, py + 104, 38, 29, 0, Math.PI, 0);
    g.fill();
    g.strokeStyle = '#5b5544';
    g.lineWidth = 2;
    g.strokeRect(px, py, 98, 122);
    g.fillStyle = '#5b5544';
    g.font = '10px "IBM Plex Mono", monospace';
    g.fillText(locale.t('doc.photo'), px + 33, py + 138);
  }

  // seal
  const cx = width - 96;
  const cy = height - 102;
  g.strokeStyle = 'rgba(125,27,27,.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, 48, 0, 7);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 35, 0, 7);
  g.stroke();
  g.fillStyle = 'rgba(125,27,27,.6)';
  g.font = 'bold 10px "IBM Plex Mono", monospace';
  g.textAlign = 'center';
  g.fillText('PROVINCIA', cx, cy - 8);
  g.fillText('DE BUENOS AIRES', cx, cy + 5);
  g.fillText('20231', cx, cy + 19);
  g.textAlign = 'left';

  // barcode
  const bx = pad;
  const by = height - 72;
  g.fillStyle = '#f3eed8';
  g.fillRect(bx, by, 160, 40);
  g.fillStyle = '#111';
  let x = bx + 6;
  for (let i = 0; i < 40; i++) {
    const bw = 1 + Math.floor(Math.random() * 3);
    if (Math.random() > 0.3) g.fillRect(x, by + 4, bw, 23);
    x += bw + 1 + Math.floor(Math.random() * 2);
    if (x > bx + 150) break;
  }
  g.font = '10px "IBM Plex Mono", monospace';
  g.fillText(`CF-${doc.barcodeSeed}`, bx + 6, by + 36);

  // signature
  if (doc.signature) {
    g.strokeStyle = '#25324a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(width - 210, height - 96);
    g.bezierCurveTo(width - 180, height - 120, width - 160, height - 70, width - 130, height - 96);
    g.stroke();
    g.fillStyle = '#5b5544';
    g.font = '10px "IBM Plex Mono", monospace';
    g.textAlign = 'center';
    g.fillText(locale.t('doc.signature'), width - 168, height - 76);
    g.textAlign = 'left';
  }

  // footer
  g.fillStyle = 'rgba(60,55,40,.8)';
  g.font = '10px "IBM Plex Mono", monospace';
  g.fillText(locale.t(doc.footer), pad, height - 16);

  // stamp placeholder
  g.strokeStyle = 'rgba(80,70,50,.3)';
  g.lineWidth = 2;
  g.setLineDash([6, 6]);
  g.strokeRect(width - 190, 92, 150, 54);
  g.setLineDash([]);
  g.fillStyle = 'rgba(80,70,50,.45)';
  g.font = '10px "IBM Plex Mono", monospace';
  g.textAlign = 'center';
  g.fillText(locale.t('doc.stampHere'), width - 115, 123);
  g.textAlign = 'left';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function makeStampTexture(text, color = '#b3252b') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 512, 192);
  g.strokeStyle = color;
  g.lineWidth = 14;
  g.strokeRect(12, 12, 488, 168);
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.strokeRect(32, 30, 448, 132);
  g.fillStyle = color;
  g.font = 'bold 62px "Bebas Neue", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
