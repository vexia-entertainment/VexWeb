import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface AgencyConfig {
  id: string;
  index: string;
  name: string;
  hostLabel: string;
  focus: string;
  units: string;
  status: string;
  statusKey: 'active' | 'coming_soon';
  statusVariant: 'emerald' | 'cyan' | 'violet';
  url: string;
  ctaLabel: string;
  isComingSoon: boolean;
  modalMessage?: string;
}

interface PortalSandbox {
  PORTAL_CONFIG: {
    site: {
      name: string;
      domain: string;
      copyrightYear: number;
      logoUrl: string;
      logoWordmarkUrl: string;
    };
    agencies: Record<string, AgencyConfig>;
    socials: Record<
      string,
      { id: string; label: string; url: string; handle: string; isComingSoon?: boolean }
    >;
    credits: {
      footerNote: string;
      intro: string;
      groups: Array<{ title: string; items: Array<{ role: string; name: string }> }>;
    };
  };
  getAgencyList: (cfg: PortalSandbox['PORTAL_CONFIG']) => AgencyConfig[];
  filterAgencies: (list: AgencyConfig[], filterKey: string) => AgencyConfig[];
  countAgenciesByStatus: (list: AgencyConfig[]) => {
    all: number;
    active: number;
    coming_soon: number;
  };
}

function loadPortalLogicFromIndexHtml(): { html: string; sandbox: PortalSandbox } {
  const indexPath = path.resolve(process.cwd(), 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'Expected inline <script> block in index.html');

  const scriptBody = scriptMatch[1];
  const initIndex = scriptBody.indexOf('(function initVexiaPortal()');
  assert.ok(initIndex > 0, 'Expected initVexiaPortal IIFE after pure logic helpers');

  const pureSection = `${scriptBody.slice(0, initIndex)}
    globalThis.__PORTAL_EXPORTS__ = {
      PORTAL_CONFIG,
      getAgencyList,
      filterAgencies,
      countAgenciesByStatus,
    };
  `;

  const context = vm.createContext({});
  vm.runInContext(pureSection, context);
  const exportsObj = (context as { __PORTAL_EXPORTS__?: PortalSandbox }).__PORTAL_EXPORTS__;
  assert.ok(exportsObj, 'Expected pure portal exports from index.html script');

  return { html, sandbox: exportsObj };
}

test('index.html is a standalone single-file portal without module script dependencies', () => {
  const { html } = loadPortalLogicFromIndexHtml();
  assert.doesNotMatch(html, /src="\/src\/main\.tsx"/);
  assert.match(html, /VEXIA ENTERTAINMENT/);
  assert.match(html, /© 2026 Vexia Entertainment/);
});

test('PORTAL_CONFIG defines MyVex, V-Core, and VMa with required URLs and metadata', () => {
  const { sandbox } = loadPortalLogicFromIndexHtml();
  const { agencies, socials, site } = sandbox.PORTAL_CONFIG;

  assert.equal(site.name, 'Vexia Entertainment');
  assert.equal(site.domain, 'vexia.my.id');
  assert.equal(site.copyrightYear, 2026);
  assert.equal(
    site.logoUrl,
    '/assets/aistudio/Salinan_dari_Salinan_dari_VOOX_20261230_103959_0000_3ea4b548.png'
  );
  assert.equal(
    site.logoWordmarkUrl,
    '/assets/aistudio/Salinan_dari_Salinan_dari_VOOX_20261230_105923_0000_2a01801f.png'
  );

  assert.equal(agencies.myvex.url, 'https://myvex.vexia.my.id');
  assert.equal(agencies.myvex.focus, 'Jaringan Server & Game');
  assert.match(agencies.myvex.units, /MyAPixel Server/);
  assert.match(agencies.myvex.units, /MyAPixel Realms/);
  assert.match(agencies.myvex.units, /MyAPixel APP Game/);
  assert.equal(agencies.myvex.status, 'Aktif');
  assert.equal(agencies.myvex.statusVariant, 'emerald');
  assert.equal(agencies.myvex.isComingSoon, false);

  assert.equal(agencies.vcore.url, 'https://vcore.vexia.my.id');
  assert.equal(agencies.vcore.focus, 'Konsep Merek Teknologi Fiksi');
  assert.match(agencies.vcore.units, /Vexia Indonesia/);
  assert.equal(agencies.vcore.status, 'Aktif');
  assert.equal(agencies.vcore.statusVariant, 'cyan');
  assert.equal(agencies.vcore.isComingSoon, false);

  assert.equal(agencies.vma.focus, 'Pusat Hiburan & Karya Digital');
  assert.match(agencies.vma.units, /NOTHING/);
  assert.equal(agencies.vma.status, 'Coming Soon');
  assert.equal(agencies.vma.statusVariant, 'violet');
  assert.equal(agencies.vma.isComingSoon, true);

  assert.deepEqual(Object.keys(socials).sort(), ['discord', 'email', 'github', 'tiktok']);
  assert.equal(socials.github.isComingSoon, false);
  assert.equal(socials.github.url, 'https://github.com/vexia-entertainment');
  assert.equal(socials.email.handle, 'vexia.entertainment@gmail.com');
  assert.equal(socials.email.url, 'mailto:vexia.entertainment@gmail.com');

  const { credits } = sandbox.PORTAL_CONFIG;
  assert.ok(credits.footerNote.includes('Vexia Entertainment'));
  assert.ok(credits.groups.length >= 3);
  assert.ok(credits.groups.every((g) => g.title.length > 0 && g.items.length > 0));
  assert.equal(credits.groups[0].items[0].name, 'Yonif Erdi Saputra & Alfi Syahrin');
});

test('filterAgencies and countAgenciesByStatus return accurate filtered subsets', () => {
  const { sandbox } = loadPortalLogicFromIndexHtml();
  const list = sandbox.getAgencyList(sandbox.PORTAL_CONFIG);

  const counts = sandbox.countAgenciesByStatus(list);
  assert.deepEqual({ ...counts }, { all: 3, active: 2, coming_soon: 1 });

  assert.equal(sandbox.filterAgencies(list, 'all').length, 3);
  assert.deepEqual(
    Array.from(sandbox.filterAgencies(list, 'active'), (a) => a.id),
    ['myvex', 'vcore']
  );
  assert.deepEqual(
    Array.from(sandbox.filterAgencies(list, 'coming_soon'), (a) => a.id),
    ['vma']
  );
});
