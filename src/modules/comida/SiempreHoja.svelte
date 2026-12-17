<script lang="ts">
  import Hoja from '../../core/Hoja.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { nav } from '../../core/nav.svelte';
  import { guardarSiempre, leerSiempre } from './datos';
  import { limpiarSiempre, type ItemSiempre } from './siempre';

  // Mi desayuno de siempre. Los números los escribes tú (o los de la etiqueta): la app no los inventa.
  let { alGuardar }: { alGuardar?: () => void } = $props();
  let filas = $state<{ n: string; por: string; k: string; p: string; c: string; g: string }[]>([]);
  let listo = $state(false);
  const vacia = () => ({ n: '', por: '', k: '', p: '', c: '', g: '' });
  const texto = (x: number | null | undefined) => (x == null ? '' : String(x));
  leerSiempre().then((s) => {
    filas = s?.items.length ? s.items.map((i) => ({ n: i.n, por: i.por ?? '', k: texto(i.k), p: (i.p ? texto(i.p) : ''), c: (i.c ? texto(i.c) : ''), g: (i.g ? texto(i.g) : '') })) : [vacia(), vacia()];
    listo = true;
  });
  const aItems = (): ItemSiempre[] => limpiarSiempre(filas.map((f) => ({ n: f.n, por: f.por, k: f.k.trim() === '' ? null : Number(f.k.replace(',', '.')), p: Number(f.p.replace(',', '.')), c: Number(f.c.replace(',', '.')), g: Number(f.g.replace(',', '.')) })));
  async function guardar() {
    const items = aItems();
    await guardarSiempre({ items });
    nav.cerrar();
    avisos.mostrar(items.length ? 'Listo. Desde mañana tu desayuno de siempre cuenta solo.' : 'Quité tu desayuno de siempre.');
    alGuardar?.();
  }
</script>

<Hoja titulo="Mi desayuno de siempre">
  <p class="seg-help">Escribe lo que desayunas casi todos los días, con los números de la etiqueta o los que tú sepas. Después de las 9 cuenta solo; si un día fue distinto, un toque lo corrige.</p>
  {#if listo}
    {#each filas as f, i (i)}
      <fieldset class="sp-fila">
        <legend>Alimento {i + 1}</legend>
        <div class="man"><label for={'sp-n' + i}>Nombre</label><input id={'sp-n' + i} type="text" autocomplete="off" placeholder={i === 0 ? 'Ej. Chobani de coco' : 'Ej. Latte con leche 2%'} bind:value={f.n} /></div>
        <div class="man"><label for={'sp-por' + i}>Porción (opcional)</label><input id={'sp-por' + i} type="text" autocomplete="off" placeholder="Ej. 1 vaso" bind:value={f.por} /></div>
        <div class="sp-num">
          <div class="man"><label for={'sp-k' + i}>kcal</label><input id={'sp-k' + i} type="text" inputmode="decimal" bind:value={f.k} /></div>
          <div class="man"><label for={'sp-p' + i}>Prot. g</label><input id={'sp-p' + i} type="text" inputmode="decimal" bind:value={f.p} /></div>
          <div class="man"><label for={'sp-c' + i}>Carb. g</label><input id={'sp-c' + i} type="text" inputmode="decimal" bind:value={f.c} /></div>
          <div class="man"><label for={'sp-g' + i}>Grasa g</label><input id={'sp-g' + i} type="text" inputmode="decimal" bind:value={f.g} /></div>
        </div>
        {#if filas.length > 1}<button class="link-btn" onclick={() => (filas = filas.filter((_, j) => j !== i))} aria-label={'Quitar el alimento ' + (i + 1)}>Quitar</button>{/if}
      </fieldset>
    {/each}
    <button class="ghost" onclick={() => (filas = [...filas, vacia()])}>+ Otro alimento</button>
    <button class="start" onclick={guardar}>Guardar</button>
  {/if}
</Hoja>
