import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMiniCcsAsset,
  isMiniCcsExperience,
  isMiniCcsProduct,
  isMiniCcsProject,
  isMiniCcsText,
} from './miniccsDetection.ts';

test('isMiniCcsText matches English, hyphenated, and Persian spellings', () => {
  assert.equal(isMiniCcsText('MiniCCS V.1 Adapter'), true);
  assert.equal(isMiniCcsText('mini-ccs-pro'), true);
  assert.equal(isMiniCcsText('مبدل مینی‌سی‌سی‌اس خودرو'), true);
  assert.equal(isMiniCcsText('مینی سی سی اس'), true);
  assert.equal(isMiniCcsText('STM32 CAN Analyzer'), false);
  assert.equal(isMiniCcsText(undefined), false);
});

test('isMiniCcsProject matches canonical miniccs id and MiniCCS titles', () => {
  assert.equal(isMiniCcsProject({ id: 'miniccs', title: 'Adapter' }), true);
  assert.equal(
    isMiniCcsProject({ id: 'custom-1', title: 'MiniCCS V2 Hardware' }),
    true
  );
  assert.equal(
    isMiniCcsProject({ id: 'instrument-cluster', title: 'Digital Cluster' }),
    false
  );
});

test('isMiniCcsProduct matches MiniCCS products without false positives on default starter image', () => {
  assert.equal(
    isMiniCcsProduct({
      id: 'prod-miniccs',
      sku: 'PV-001',
      titleEn: 'USB-to-CAN Pocket Adapter',
      imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
    }),
    true
  );
  assert.equal(
    isMiniCcsProduct({
      id: 'hw-abc',
      sku: 'MINICCS-V1',
      titleEn: 'Pocket CAN Interface',
    }),
    true
  );
  assert.equal(
    isMiniCcsProduct({
      id: 'hw-xyz',
      sku: 'PV-102',
      titleEn: 'Custom Board',
      titleFa: 'برد مینی‌سی‌سی‌اس نسخه ۱',
    }),
    true
  );
  assert.equal(
    isMiniCcsProduct({
      id: 'hw-layout',
      sku: 'PV-105',
      titleEn: 'Dual PHY Dongle',
      galleryUrls: ['/assets/aistudio/image.png_760629ab.jpeg'],
    }),
    true
  );
  // Generic new product using only the default admin template cover image must NOT falsely trigger MiniCCS 3D
  assert.equal(
    isMiniCcsProduct({
      id: 'hw-999',
      sku: 'PV-999',
      titleEn: 'Oscilloscope Probe Cable',
      titleFa: 'پراب اسیلوسکوپ',
      tags: ['probe', 'lab'],
      imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
      galleryUrls: ['/assets/aistudio/image.png__1__fe8edbf3.jpeg'],
    }),
    false
  );
});

test('isMiniCcsAsset and isMiniCcsExperience detect MiniCCS photos and CROUSE R&D experience', () => {
  assert.equal(
    isMiniCcsAsset({ src: '/assets/aistudio/image.png__1__fe8edbf3.jpeg' }),
    true
  );
  assert.equal(
    isMiniCcsAsset({ src: '/assets/other.jpg', caption: 'MiniCCS V.1 Render' }),
    true
  );
  assert.equal(
    isMiniCcsAsset({ src: '/assets/other.jpg', caption: 'Cluster UI' }),
    false
  );

  assert.equal(isMiniCcsExperience({ id: 'crouse-rd' }), true);
  assert.equal(
    isMiniCcsExperience({
      id: 'other',
      summaryPoints: ['Engineered CAN interface (MiniCCS) in Altium Designer.'],
    }),
    true
  );
  assert.equal(
    isMiniCcsExperience({ id: 'iust-ta', summaryPoints: ['Teaching Assistant'] }),
    false
  );
});
