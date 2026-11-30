import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { SorteosExpressService } from '../service/sorteos-express.service';
import { SorteosExpressComponent } from './sorteos-express.component';

describe('SorteosExpressComponent scheduled draws', () => {
  it('shows the most recently scheduled raffle first', () => {
    const service = jasmine.createSpyObj<SorteosExpressService>(
      'SorteosExpressService',
      ['publicos', 'obtenerGanadores']
    );
    const authService = jasmine.createSpyObj<AuthService>('AuthService', ['getUsuarioActual']);
    const toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['success', 'error', 'info', 'warning']);
    const now = Date.now();
    service.publicos.and.returnValue(of({
      sorteos: [
        { id: 'older', programado_para: new Date(now + 3600000).toISOString(), ganadores: [] },
        { id: 'newer', programado_para: new Date(now + 7200000).toISOString(), ganadores: [] }
      ]
    }));

    const component = new SorteosExpressComponent(service, authService, toastr);
    component.cargarSilencioso();

    expect(component.sorteos.map((sorteo) => sorteo.id)).toEqual(['newer', 'older']);
  });

  it('requests and displays winners when a scheduled draw is due', () => {
    const service = jasmine.createSpyObj<SorteosExpressService>(
      'SorteosExpressService',
      ['publicos', 'obtenerGanadores']
    );
    const authService = jasmine.createSpyObj<AuthService>('AuthService', ['getUsuarioActual']);
    const toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['success', 'error', 'info', 'warning']);
    const sorteoId = `scheduled-${Date.now()}`;

    service.publicos.and.returnValue(of({
      sorteos: [{
        id: sorteoId,
        estado: 'activo',
        programado_para: new Date(Date.now() - 60000).toISOString(),
        ganadores: []
      }]
    }));
    service.obtenerGanadores.and.returnValue(of({
      ganadores: [{ posicion: 1, username: 'ganador' }],
      seed: 'seed',
      sorteo: { estado: 'finalizado' }
    }));

    const component = new SorteosExpressComponent(service, authService, toastr);
    component.cargarSilencioso();

    expect(service.obtenerGanadores).toHaveBeenCalledOnceWith(sorteoId);
    expect(component.sorteos[0].estado).toBe('finalizado');
    expect(component.sorteos[0].ganadores).toEqual([{ posicion: 1, username: 'ganador' }]);

    component.ngOnDestroy();
  });
});
