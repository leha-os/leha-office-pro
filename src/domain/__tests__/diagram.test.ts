import { Blob } from 'node:buffer';
import { DecompressionStream } from 'node:stream/web';
import { deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DIAGRAM_TEMPLATES, diagramSvg, openDrawio, toDrawio } from '../diagram/diagram';

beforeAll(() => {
  vi.stubGlobal('Blob', Blob);
  vi.stubGlobal('DecompressionStream', DecompressionStream);
});
afterAll(() => vi.unstubAllGlobals());

describe('diagrams.net files', () => {
  it('round-trips titles, positions, colors, shapes and edge labels', async () => {
    const diagram = structuredClone(DIAGRAM_TEMPLATES.approval);
    diagram.title = 'Chi phí <A> & "B"';
    diagram.nodes[0].text = 'Duyệt A / B\nĐợt 2';
    const pages = openDrawio(toDrawio(diagram));
    expect(await pages[0].read()).toEqual(diagram);
  });

  it('reads compressed pages without flattening all pages into one', async () => {
    const xml = toDrawio(DIAGRAM_TEMPLATES.org).match(/<mxGraphModel>.*<\/mxGraphModel>/)?.[0] ?? '';
    const encoded = deflateRawSync(encodeURIComponent(xml)).toString('base64');
    const pages = openDrawio(`<mxfile><diagram name="Tổ chức">${encoded}</diagram><diagram name="Bản sao">${xml}</diagram></mxfile>`);
    expect(pages.map((item) => item.name)).toEqual(['Tổ chức', 'Bản sao']);
    expect((await pages[0].read()).nodes).toHaveLength(5);
    expect((await pages[1].read()).edges).toHaveLength(4);
  });

  it('reads common wrapped vertices and stores HTML labels as plain text', async () => {
    const xml = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
    <object id="a" label="&lt;b&gt;Mua hàng&lt;/b&gt;"><mxCell style="html=1;" vertex="1" parent="1"><mxGeometry x="10" y="20" width="120" height="50" as="geometry"/></mxCell></object></root></mxGraphModel>`;
    const diagram = await openDrawio(xml)[0].read();
    expect(diagram.nodes[0]).toMatchObject({ text: 'Mua hàng', x: 10, y: 20 });
  });

  it('rejects malformed XML and entity declarations', () => {
    expect(() => openDrawio('<mxfile>')).toThrow('Không đọc được XML');
    expect(() => openDrawio('<!DOCTYPE mxfile SYSTEM "https://example.invalid/private"><mxfile/>')).toThrow('khai báo XML');
  });

  it('escapes labels when exporting SVG', () => {
    const diagram = structuredClone(DIAGRAM_TEMPLATES.org);
    diagram.nodes[0].text = '<script> &';
    const xml = diagramSvg(diagram);
    expect(xml).toContain('&lt;script&gt; &amp;');
    expect(xml).not.toContain('<script>');
  });
});
