import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { SorteosExpressService } from '../../service/sorteos-express.service';

export interface PremioItem {
  titulo: string;
  cantidad: number;
}

@Component({
  selector: 'app-sorteo-express-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './sorteo-express-admin.component.html',
  styleUrl: './sorteo-express-admin.component.css'
})
export class SorteoExpressAdminComponent implements OnInit, OnDestroy {
  vista: 'lista' | 'wizard' = 'lista';
  cargando = false;
  sorteos: any[] = [];
  busqueda = '';
  filtro: 'todos' | 'activos' | 'programados' | 'finalizados' = 'todos';

  paso: 1 | 2 | 3 = 1;
  editandoId: string | null = null;
  sorteoActual: any = null;

  titulo = '';
  descripcion = '';
  cantidadGanadores = 1;
  premioTitulo = 'Premio principal';
  participantesTexto = '';
  premiosTexto = '';
  programar = false;
  programadoPara = '';

  premios: PremioItem[] = [{ titulo: '', cantidad: 1 }];
  nuevoParticipante = '';

  errorFecha = '';
  errorTitulo = '';
  errorParticipantes = '';
  errorPremios = '';

  fuentes: any[] = [];
  guardando = false;
  sorteando = false;
  ganadores: any[] = [];
  seed = '';
  errorSorteoAutomatico = '';
  private sorteoPoll: ReturnType<typeof setInterval> | null = null;
  private ultimoIntentoAutomatico = 0;

  constructor(
    private service: SorteosExpressService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.cargarSorteos();
    this.sorteoPoll = setInterval(() => this.intentarSortearProgramado(), 15000);
  }

  ngOnDestroy(): void {
    if (this.sorteoPoll) clearInterval(this.sorteoPoll);
  }

  cargarSorteos(): void {
    this.cargando = true;
    this.service.listar().subscribe({
      next: (res: any) => {
        this.sorteos = res.sorteos || [];
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastr.error('No se pudieron cargar los sorteos express');
      }
    });
  }

  get sorteosFiltrados(): any[] {
    let lista = [...this.sorteos];
    if (this.filtro === 'activos') lista = lista.filter((s) => s.estado === 'activo');
    if (this.filtro === 'programados') lista = lista.filter((s) => s.estado === 'programado');
    if (this.filtro === 'finalizados') lista = lista.filter((s) => s.estado === 'finalizado');

    const term = this.busqueda.trim().toLowerCase();
    if (term) {
      lista = lista.filter(
        (s) =>
          (s.titulo || '').toLowerCase().includes(term) ||
          (s.descripcion || '').toLowerCase().includes(term)
      );
    }
    return lista;
  }

  etiquetaEstado(estado: string): string {
    switch (estado) {
      case 'programado':
        return 'Programado';
      case 'activo':
        return 'Activo';
      case 'cerrado':
        return 'Cerrado';
      case 'finalizado':
        return 'Finalizado';
      default:
        return 'Borrador';
    }
  }

  portadaSorteo(s: any): string | null {
    const conImagen = (s.fuentes || []).find((f: any) => f.imagen_url);
    return conImagen?.imagen_url || null;
  }

  participanteGanador(ganador: any): string {
    const nombre = String(ganador?.nombre || ganador?.username || '');
    if (ganador?.nombre && ganador.nombre === ganador.username) return nombre;
    if (nombre.includes(' ')) return nombre;
    return `@${ganador?.username || nombre}`;
  }

  nombresGanadores(s: any): string {
    return (s.ganadores || [])
      .slice(0, 4)
      .map((ganador: any) => this.participanteGanador(ganador))
      .join(' · ');
  }

  get participantesIngresados(): string[] {
    return this.parsearLista(this.participantesTexto, true, true);
  }

  get totalEntradas(): number {
    return this.participantesTexto
      .split(/[,\n;]+/)
      .map((item) => item.trim())
      .filter(Boolean).length;
  }

  get totalDuplicados(): number {
    return Math.max(0, this.totalEntradas - this.participantesIngresados.length);
  }

  agregarNuevoParticipante(): void {
    const entrada = (this.nuevoParticipante || '').trim().replace(/^@/, '');
    if (!entrada) {
      this.toastr.info('Escribe un nombre o usuario para agregar');
      return;
    }

    const existentes = this.participantesIngresados;
    if (existentes.some((p) => p.toLowerCase() === entrada.toLowerCase())) {
      this.toastr.warning(`"${entrada}" ya está en la lista.`);
      return;
    }

    if (this.participantesTexto.trim()) {
      this.participantesTexto = this.participantesTexto.trim() + '\n' + entrada;
    } else {
      this.participantesTexto = entrada;
    }
    this.nuevoParticipante = '';
    this.errorParticipantes = '';
    this.toastr.success(`Participante añadido`);
  }

  eliminarParticipante(nombre: string): void {
    const filtrados = this.participantesIngresados.filter(
      (p) => p.toLowerCase() !== nombre.toLowerCase()
    );
    this.participantesTexto = filtrados.join('\n');
  }

  limpiarNumeracion(): void {
    if (!this.participantesTexto.trim()) return;
    const lineas = this.participantesTexto.split('\n');
    const limpias = lineas.map((linea) => {
      return linea.replace(/^(\s*[\d]+[\.\)\-\:\s]+|[\•\-\*\>]\s*)/, '').trim();
    });
    this.participantesTexto = limpias.filter(Boolean).join('\n');
    this.toastr.success('Numeración y viñetas eliminadas');
  }

  limpiarDuplicados(): void {
    const unicos = this.participantesIngresados;
    this.participantesTexto = unicos.join('\n');
    this.toastr.success('Duplicados removidos');
  }

  vaciarLista(): void {
    this.participantesTexto = '';
    this.nuevoParticipante = '';
    this.errorParticipantes = '';
  }

  agregarPremio(): void {
    const num = this.premios.length + 1;
    this.premios.push({ titulo: `Premio #${num}`, cantidad: 1 });
    this.errorPremios = '';
  }

  eliminarPremio(index: number): void {
    if (this.premios.length <= 1) {
      this.toastr.info('Debe haber al menos un premio configurado');
      return;
    }
    this.premios.splice(index, 1);
  }

  cambiarCantidadPremio(index: number, delta: number): void {
    const item = this.premios[index];
    if (!item) return;
    const actual = Math.max(1, Number(item.cantidad) || 1);
    const nueva = actual + delta;
    if (nueva >= 1) {
      item.cantidad = nueva;
    }
  }

  get totalPremiosGanadores(): number {
    return this.premios.reduce((acc, p) => acc + Math.max(1, Math.round(Number(p.cantidad) || 1)), 0);
  }

  get premiosValidos(): PremioItem[] {
    return this.premios
      .map((p) => ({
        titulo: String(p.titulo || '').trim(),
        cantidad: Math.max(1, Math.round(Number(p.cantidad) || 1))
      }))
      .filter((p) => p.titulo.length > 0);
  }

  get minFechaProgramada(): string {
    const now = new Date();
    // 2 minutes in the future buffer
    now.setMinutes(now.getMinutes() + 2);
    return this.aInputLocal(now);
  }

  validarFechaProgramada(): boolean {
    if (!this.programar) {
      this.errorFecha = '';
      return true;
    }
    if (!this.programadoPara) {
      this.errorFecha = 'Selecciona la fecha y hora de publicación.';
      return false;
    }
    const fecha = new Date(this.programadoPara);
    if (isNaN(fecha.getTime())) {
      this.errorFecha = 'La fecha y hora de programación no es válida.';
      return false;
    }
    const ahora = new Date();
    if (fecha.getTime() <= ahora.getTime()) {
      this.errorFecha = 'La fecha y hora de publicación no puede ser en el pasado ni en la hora actual. Debe ser una hora futura.';
      return false;
    }
    this.errorFecha = '';
    return true;
  }

  ajustarHoras(horas: number): void {
    const base = new Date();
    base.setTime(base.getTime() + horas * 60 * 60 * 1000);
    this.programadoPara = this.aInputLocal(base);
    this.validarFechaProgramada();
  }

  private parsearLista(texto: string, deduplicar: boolean, quitarArroba = false): string[] {
    const entradas = (texto || '')
      .split(/[,\n;]+/)
      .map((item) => {
        const entrada = item.trim();
        return quitarArroba ? entrada.replace(/^@/, '') : entrada;
      })
      .filter(Boolean);
    if (!deduplicar) return entradas;

    const vistos = new Set<string>();
    return entradas.filter((item) => {
      const clave = item.toLocaleLowerCase();
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    });
  }

  nuevoSorteo(): void {
    this.editandoId = null;
    this.sorteoActual = null;
    this.paso = 1;
    this.titulo = '';
    this.descripcion = '';
    this.cantidadGanadores = 1;
    this.premioTitulo = 'Premio principal';
    this.participantesTexto = '';
    this.nuevoParticipante = '';
    this.premios = [{ titulo: '', cantidad: 1 }];
    this.premiosTexto = '';
    this.errorFecha = '';
    this.errorTitulo = '';
    this.errorParticipantes = '';
    this.errorPremios = '';
    this.programar = true;
    const fechaDefecto = new Date();
    fechaDefecto.setHours(fechaDefecto.getHours() + 2);
    this.programadoPara = this.aInputLocal(fechaDefecto);
    this.fuentes = [];
    this.ganadores = [];
    this.seed = '';
    this.errorSorteoAutomatico = '';
    this.ultimoIntentoAutomatico = 0;
    this.vista = 'wizard';
  }

  abrirSorteo(s: any): void {
    this.cargando = true;
    this.service.obtener(s.id).subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (!res?.sorteo) return;
        this.cargarEnFormulario(res.sorteo);
        this.vista = 'wizard';
        this.paso = this.soloVerGanadores || res.sorteo.programado_para ? 3 : 2;
        this.intentarSortearProgramado();
      },
      error: () => {
        this.cargando = false;
        this.toastr.error('No se pudo abrir el sorteo express');
      }
    });
  }

  private cargarEnFormulario(sorteo: any): void {
    this.editandoId = sorteo.id;
    this.sorteoActual = sorteo;
    this.titulo = sorteo.titulo || '';
    this.descripcion = sorteo.descripcion || '';
    this.cantidadGanadores = sorteo.cantidad_ganadores || 1;
    this.premioTitulo = sorteo.premios?.[0]?.titulo || 'Premio principal';

    if (Array.isArray(sorteo.premios) && sorteo.premios.length > 0) {
      this.premios = sorteo.premios.map((p: any) => ({
        titulo: p.titulo || 'Premio',
        cantidad: Math.max(1, Number(p.cantidad) || 1)
      }));
    } else if (sorteo.premio_titulo) {
      this.premios = [{ titulo: sorteo.premio_titulo, cantidad: sorteo.cantidad_ganadores || 1 }];
    } else {
      this.premios = [{ titulo: 'Premio principal', cantidad: 1 }];
    }

    this.premiosTexto = this.premios
      .flatMap((p) => Array(p.cantidad).fill(p.titulo))
      .join('\n');

    const participantesManuales = Array.isArray(sorteo.participantes_manuales)
      ? sorteo.participantes_manuales
      : [];
    const participantes = participantesManuales.length
      ? participantesManuales
      : (sorteo.fuentes || []).flatMap((fuente: any) => fuente.participantes || []);
    this.participantesTexto = participantes
      .map((participante: any) => participante.nombre || participante.username || '')
      .filter(Boolean)
      .join('\n');
    this.nuevoParticipante = '';
    this.errorFecha = '';
    this.errorTitulo = '';
    this.errorParticipantes = '';
    this.errorPremios = '';

    this.programar = Boolean(sorteo.programado_para);
    this.programadoPara = sorteo.programado_para ? this.aInputLocal(sorteo.programado_para) : '';
    this.fuentes = sorteo.fuentes || [];
    this.ganadores = sorteo.ganadores || [];
    this.seed = sorteo.seed || '';
    this.errorSorteoAutomatico = '';
    this.ultimoIntentoAutomatico = 0;
  }

  eliminarSorteo(s: any): void {
    Swal.fire({
      title: '¿Eliminar sorteo express?',
      text: `Se borrarán "${s.titulo}" y sus datos. Esta acción no se puede deshacer.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      confirmButtonColor: '#EF4444',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;
      this.service.eliminar(s.id).subscribe({
        next: () => {
          this.toastr.success('Sorteo express eliminado');
          this.cargarSorteos();
        },
        error: () => this.toastr.error('No se pudo eliminar el sorteo')
      });
    });
  }

  volverLista(): void {
    this.vista = 'lista';
    this.cargarSorteos();
  }

  get participantesTotales(): number {
    const manuales = this.participantesIngresados;
    if (manuales.length || (this.editandoId && this.sorteoActual?.lista_cerrada)) {
      return manuales.length;
    }
    return this.fuentes.reduce((acc, fuente) => acc + Number(fuente.participantes_count || 0), 0);
  }

  get soloVerGanadores(): boolean {
    return this.sorteoActual?.estado === 'finalizado' || this.ganadores.length > 0;
  }

  navegarPaso(paso: 1 | 2 | 3): void {
    if (this.soloVerGanadores && paso !== 3) return;
    if (paso === 3 && !this.editandoId) return;
    this.paso = paso;
  }

  irPaso2(): void {
    if (this.soloVerGanadores) return;
    this.errorParticipantes = '';
    if (!this.participantesIngresados.length) {
      this.errorParticipantes = 'Ingresa al menos un participante para continuar';
      this.toastr.warning(this.errorParticipantes);
      return;
    }
    this.paso = 2;
  }

  async guardarConfiguracion(): Promise<void> {
    if (this.soloVerGanadores) {
      this.toastr.error('Esta rifa ya finalizó y solo se pueden consultar sus ganadores.');
      return;
    }

    this.errorTitulo = '';
    this.errorParticipantes = '';
    this.errorPremios = '';
    this.errorFecha = '';

    const participantes = this.participantesIngresados;
    if (!participantes.length) {
      this.errorParticipantes = 'Ingresa al menos un participante';
      this.toastr.warning(this.errorParticipantes);
      this.paso = 1;
      return;
    }
    if (!this.titulo.trim()) {
      this.errorTitulo = 'Escribe un título para el sorteo';
      this.toastr.warning(this.errorTitulo);
      return;
    }

    const premios = this.premiosValidos;
    if (!premios.length) {
      this.errorPremios = 'Ingresa al menos un premio con título';
      this.toastr.warning(this.errorPremios);
      return;
    }

    const totalGanadores = this.totalPremiosGanadores;
    if (totalGanadores > participantes.length) {
      this.errorPremios = `Tienes ${totalGanadores} ganadores configurados en premios, pero solo ${participantes.length} participantes. No puede haber más ganadores que participantes.`;
      this.toastr.warning(this.errorPremios);
      return;
    }

    if (this.programar && !this.validarFechaProgramada()) {
      this.toastr.error(this.errorFecha || 'La fecha de publicación no puede ser en el pasado.');
      return;
    }

    this.guardando = true;
    const estabaEditando = Boolean(this.editandoId);
    this.cantidadGanadores = totalGanadores;
    this.premioTitulo = premios[0]?.titulo || 'Premio principal';

    const payload = {
      titulo: this.titulo.trim(),
      descripcion: this.descripcion.trim(),
      cantidad_ganadores: this.cantidadGanadores,
      premio_titulo: this.premioTitulo,
      premios: premios.map((p) => ({ titulo: p.titulo, cantidad: p.cantidad })),
      participantes_manuales: participantes.map((nombre) => ({
        username: nombre,
        nombre,
        texto: 'Lista manual'
      })),
      programado_para: this.programar && this.programadoPara
        ? new Date(this.programadoPara).toISOString()
        : null
    };

    try {
      const res: any = estabaEditando
        ? await firstValueFrom(this.service.editar(this.editandoId as string, payload))
        : await firstValueFrom(this.service.crear(payload));

      if (res?.sorteo) {
        this.cargarEnFormulario(res.sorteo);

        // Si no se programó a futuro, sortear de inmediato para que los ganadores aparezcan de una vez
        if (!this.programar) {
          try {
            const drawRes: any = await firstValueFrom(
              this.service.obtenerGanadores(res.sorteo.id)
            );
            if (drawRes?.ganadores) {
              this.ganadores = drawRes.ganadores;
              this.seed = drawRes.seed || '';
              if (drawRes.sorteo) this.sorteoActual = drawRes.sorteo;
            }
          } catch {}
        }
      }

      this.toastr.success(estabaEditando ? 'Sorteo actualizado' : 'Sorteo express guardado');
      this.paso = 3;
      this.cargarSorteos();
    } catch (error: any) {
      this.toastr.error(error?.error?.error || 'No se pudo guardar el sorteo');
    } finally {
      this.guardando = false;
    }
  }

  get fechaProgramadaFutura(): boolean {
    if (!this.sorteoActual?.programado_para) return false;
    return new Date(this.sorteoActual.programado_para).getTime() > Date.now();
  }

  private async intentarSortearProgramado(): Promise<void> {
    const sorteoId = this.editandoId;
    const fechaProgramada = this.sorteoActual?.programado_para
      ? new Date(this.sorteoActual.programado_para).getTime()
      : NaN;
    if (
      this.vista !== 'wizard' ||
      this.paso !== 3 ||
      !sorteoId ||
      !Number.isFinite(fechaProgramada) ||
      fechaProgramada > Date.now() ||
      this.ganadores.length ||
      this.sorteando ||
      Date.now() - this.ultimoIntentoAutomatico < 60000
    ) {
      return;
    }

    this.ultimoIntentoAutomatico = Date.now();
    this.sorteando = true;
    this.errorSorteoAutomatico = '';
    try {
      const res: any = await firstValueFrom(this.service.obtenerGanadores(sorteoId));
      this.ganadores = res.ganadores || [];
      this.seed = res.seed || '';
      if (res.sorteo) this.sorteoActual = res.sorteo;
      if (!this.ganadores.length) {
        throw new Error('La API no devolvió ganadores para el sorteo.');
      }
      this.cargarSorteos();
    } catch (error: any) {
      this.errorSorteoAutomatico =
        error?.error?.error || error?.message || 'No se pudieron cargar los ganadores.';
    } finally {
      this.sorteando = false;
    }
  }

  obtenerGanadores(): void {
    if (!this.editandoId) {
      this.toastr.warning('Primero guarda la configuración del sorteo');
      this.paso = 2;
      return;
    }

    Swal.fire({
      title: '¿Sortear premios ahora?',
      html: `Se elegirán <b>${this.cantidadGanadores}</b> ganador(es) entre <b>${this.participantesTotales}</b> participantes de la lista.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, sortear',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;

      this.sorteando = true;
      this.service.obtenerGanadores(this.editandoId as string).subscribe({
        next: (res: any) => {
          this.sorteando = false;
          this.ganadores = res.ganadores || [];
          this.seed = res.seed || '';
          if (res.sorteo) this.sorteoActual = res.sorteo;
          this.cargarSorteos();
          this.toastr.success('¡Ganadores elegidos!');
        },
        error: (error: any) => {
          this.sorteando = false;
          Swal.fire('No se pudo sortear', error?.error?.error || 'Intenta de nuevo', 'error');
        }
      });
    });
  }

  reiniciarSorteo(): void {
    if (!this.editandoId || this.soloVerGanadores) return;

    Swal.fire({
      title: '¿Reiniciar sorteo?',
      text: 'Se borrarán los ganadores actuales y podrás volver a sortear.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, reiniciar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;

      this.service.reiniciarGanadores(this.editandoId as string).subscribe({
        next: (res: any) => {
          this.ganadores = [];
          this.seed = '';
          if (res?.sorteo) {
            this.sorteoActual = res.sorteo;
            this.fuentes = res.sorteo.fuentes || this.fuentes;
          }
          this.toastr.success('Sorteo reiniciado');
          this.cargarSorteos();
        },
        error: () => this.toastr.error('No se pudo reiniciar el sorteo')
      });
    });
  }

  copiarGanadores(): void {
    const texto = this.ganadores
      .map((ganador) => `${ganador.posicion}. ${this.participanteGanador(ganador)} — ${ganador.premio}`)
      .join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(texto).then(
        () => this.toastr.success('Lista de ganadores copiada'),
        () => this.toastr.error('No se pudo copiar')
      );
    } else {
      this.toastr.info(texto);
    }
  }

  private aInputLocal(dateOrIso: Date | string): string {
    const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
