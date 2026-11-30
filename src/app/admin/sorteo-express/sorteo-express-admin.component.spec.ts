import { ToastrService } from 'ngx-toastr';
import { SorteoExpressAdminComponent } from './sorteo-express-admin.component';
import { SorteosExpressService } from '../../service/sorteos-express.service';

describe('SorteoExpressAdminComponent manual lists', () => {
  let component: SorteoExpressAdminComponent;

  beforeEach(() => {
    const service = jasmine.createSpyObj<SorteosExpressService>('SorteosExpressService', ['listar']);
    const toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['warning', 'success', 'error', 'info']);
    component = new SorteoExpressAdminComponent(service, toastr);
  });

  it('parses comma- and line-separated participants and ignores duplicates', () => {
    component.participantesTexto = '@ana, Luis\nANA\n@marta';

    expect(component.participantesIngresados).toEqual(['ana', 'Luis', 'marta']);
  });

  it('preserves repeated prizes as separate winners', () => {
    component.premiosTexto = 'Consola\nTarjeta de regalo, Consola';

    expect(component.premiosIngresados).toEqual(['Consola', 'Tarjeta de regalo', 'Consola']);
  });

  it('keeps finalized raffles on the winners step', () => {
    component.sorteoActual = { estado: 'finalizado' };
    component.ganadores = [{ username: 'ganador' }];
    component.paso = 3;

    component.navegarPaso(1);
    component.navegarPaso(2);

    expect(component.paso).toBe(3);
    expect(component.soloVerGanadores).toBeTrue();
  });
});
