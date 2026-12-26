import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const root = new URL('../../', import.meta.url);
const rootPath = fileURLToPath(root);
const read = (relativePath) => readFileSync(resolve(rootPath, relativePath), 'utf8');

for (const app of ['nurse', 'admin']) {
  describe(`${app} Guide demo workflow`, () => {
    const source = app === 'nurse' ? read('nurse/src/guide/GuideScreen.tsx') : read('admin/src/guide/GuidePage.tsx');

    it('shows scope-filtered topics and routes practice through the real app host', () => {
      assert.match(source, /useDemoAccess\((apiClient|guideApi)/);
      assert.match(source, /fullTour/);
      assert.match(source, /activeTour && canLaunch/);
      assert.match(source, /<DemoHost/);
      assert.match(source, /Search the guide|copy\.searchLabel/);
      if (app === 'nurse') {
        assert.match(source, /visibleNurseGuideTopics\(scopes\)/);
        assert.match(read('nurse/src/guide/tours.ts'), /NURSE_TOURS/);
      } else {
        assert.match(source, /adminGuideTopicsForUser\(user\)/);
        assert.match(source, /liveSosPending/);
        assert.match(read('admin/src/guide/tours.ts'), /ADMIN_TOURS/);
        assert.match(read('admin/src/guide/copy.ts'), /ADMIN_GUIDE_ARTICLES/);
      }
    });

    it('uses the sealed host frame rather than a drawn stand-in screen', () => {
      const host = read(`${app}/src/shared/guide/DemoHost.tsx`);
      assert.match(host, /name="nest-demo"/);
      assert.match(host, /src="\/practice\.html"/);
      assert.match(host, /sandbox="allow-scripts"/);
      const copy = read('shared/guide/copy.ts');
      assert.match(copy, /DEMO DATA - not live records/);
    });
  });
}

describe('demo device release gate', () => {
  const gate = read('shared/guide/releaseGate.ts');
  it('keeps all four owner acceptance records false and enables preview builds only by explicit mode flag', () => {
    for (const key of ['desktopBrowser', 'phoneBrowser', 'androidNurse', 'androidAdmin']) {
      assert.match(gate, new RegExp(`${key}: false`));
    }
    assert.match(gate, /Object\.values\(DEMO_DEVICE_ACCEPTANCE\)\.every\(Boolean\)/);
    assert.match(gate, /import\.meta\.env\.MODE === 'preview'/);
    assert.match(gate, /VITE_DEMO_PREVIEW === 'true'/);
  });
});

describe('reported Guide demo repair regressions', () => {
  it('resolves the Admin tour runner from the Admin app-local shared mirror', () => {
    const entryPath = resolve(rootPath, 'admin/src/demo/main.tsx');
    const source = read('admin/src/demo/main.tsx');
    const match = source.match(/import\s*\{\s*GuideTourRunner\s*\}\s*from\s*['"]([^'"]+)['"]/);
    assert.ok(match, 'Admin demo entry must import GuideTourRunner');
    const resolved = resolve(dirname(entryPath), `${match[1]}.tsx`);
    assert.equal(relative(rootPath, resolved), 'admin/src/shared/guide/TourRunner.tsx');
    assert.ok(existsSync(resolved), 'the Admin-local tour runner file must exist');
  });

  it('does not guess Admin tour targets by observing or querying arbitrary page elements', () => {
    const layout = read('admin/src/features/admin/AdminLayout.tsx');
    assert.doesNotMatch(layout, /MutationObserver|querySelectorAll\s*\(/);
    assert.match(read('admin/src/components/admin/DataTable.tsx'), /guideList/);
    assert.match(read('admin/src/components/admin/DataTable.tsx'), /guideRecordKey/);
    assert.match(read('admin/src/components/admin/PageHeader.tsx'), /data-guide="admin\.page"/);
  });

  it('makes the live emergency action exit immediately after opening the live SOS flow', () => {
    const host = read('shared/guide/DemoHost.tsx');
    assert.match(host, /emergency\.open\(\);\s*exitRef\.current\?\.\(true\)/);
    assert.match(host, /if \(immediate\) \{\s*latest\.current\.onExit\(\);/);
  });

  it('asks before entering practice in both apps and lets Cancel prevent the switch', () => {
    for (const file of ['admin/src/guide/GuidePage.tsx', 'nurse/src/guide/GuideScreen.tsx']) {
      assert.match(read(file), /confirmDemoSwitch\(/);
    }
    const helper = read('shared/guide/confirmSwitch.ts');
    assert.match(helper, /if \(!await confirmAction\(DEMO_COPY\.switchWarning\)\) return false/);
    assert.match(read('shared/guide/copy.ts'), /Before starting practice, save any work in the live app/);
  });

  it('marks the App Center, Permissions and care-setting catalogue real content targets', () => {
    assert.match(read('admin/src/features/admin/AppCenterPanel.tsx'), /<dl[^>]*data-guide="admin\.list"/);
    const governance = read('admin/src/features/admin/GovernancePages.tsx');
    assert.match(governance, /data-guide=\{scope\.id === firstScopeId \? 'admin\.record' : undefined\}/);
    assert.match(governance, /guideRecordKey="retention\.photos_months"/);
  });

  it('uses explicit confirmation anchors for multi-step Admin actions', () => {
    const tours = read('admin/src/guide/tours.ts');
    assert.match(tours, /anchor: 'admin\.dialogAction'/);
    assert.match(tours, /case 'admin\.action':\s*case 'admin\.dialogAction':\s*return \{ event: 'click' \};/);
    for (const file of [
      'admin/src/features/admin/care/FlagsAndTeamPages.tsx',
      'admin/src/features/admin/care/AlertAndTimesheetPages.tsx',
      'admin/src/features/admin/care/VisitListAndPhotosPages.tsx',
    ]) {
      assert.match(read(file), /data-guide="admin\.dialogAction"/);
    }
  });
});
