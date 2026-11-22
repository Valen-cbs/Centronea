/**
 * @vitest-environment happy-dom
 */
import { assertTestValue } from '../helpers/requireTestValue.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import type { ComponentProps } from 'react';
import AutoForm from '../../src/components/admin/AutoForm.jsx';
import { ToastProvider } from '../../src/contexts/ToastContext.jsx';

function renderAutoForm(props: Partial<ComponentProps<typeof AutoForm>> = {}) {
  return render(
    <ToastProvider>
      <AutoForm
        currentAuto={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        saving={false}
        {...props}
      />
    </ToastProvider>
  );
}

describe('AutoForm State & Photo Upload Integrity', () => {
  it('freezes the submitted draft and rejects repeated submits until saving finishes', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<void>();
    const onSubmit = vi.fn(() => promise);
    const onCancel = vi.fn();
    const currentAuto = normalizeAutoRow({ id: 'one', marca: 'Ford', modelo: 'Focus', anio: 2020, kilometros: 45000, precio: 16000, fotos: ['https://photos.example/focus.webp'] });
    const { container } = renderAutoForm({ currentAuto, onSubmit, onCancel });
    const form = container.querySelector('form');
    assertTestValue(form, "form");
    const modelo = screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(/modelo/i);
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(screen.getByRole<HTMLFieldSetElement>('group', { name: 'Ficha del vehículo' }).disabled).toBe(true);
    fireEvent.change(modelo, { target: { value: 'Cambio tardío' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar edición' })[0]);
    expect(onCancel).not.toHaveBeenCalled();
    expect(modelo.value).toBe('Focus');
    await act(async () => { finish(); });
    expect(screen.getByRole<HTMLFieldSetElement>('group', { name: 'Ficha del vehículo' }).disabled).toBe(false);
    expect(modelo.value).toBe('Focus');
  });

  it('preserves user input values and photos when parent re-renders or updates', async () => {
    const { container, rerender } = renderAutoForm({ currentAuto: null });

    const inputs = container.querySelectorAll<HTMLInputElement>('input.admin-input');
    const marcaInput = inputs[0];
    const modeloInput = inputs[1];

    fireEvent.change(marcaInput, { target: { value: 'Volkswagen' } });
    fireEvent.change(modeloInput, { target: { value: 'Amarok' } });

    expect(marcaInput.value).toBe('Volkswagen');
    expect(modeloInput.value).toBe('Amarok');

    // Simula re-render del componente padre (ej: actualización de lista de autos o paginación en AdminPanel)
    rerender(
      <ToastProvider>
        <AutoForm
          currentAuto={null}
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
          saving={false}
        />
      </ToastProvider>
    );

    // Los valores deben permanecer intactos y NO resetearse
    expect(marcaInput.value).toBe('Volkswagen');
    expect(modeloInput.value).toBe('Amarok');
  });

  it('preserves selected new files without resetting when parent re-renders', async () => {
    const { container, rerender } = renderAutoForm({ currentAuto: null });

    const fileInput = container.querySelector('input#car-photos-upload-input');
    assertTestValue(fileInput, "fileInput");
    expect(fileInput).toBeTruthy();

    const testFile = new File(['dummy-image-bytes'], 'foto-amarok.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [testFile] } });

    // La foto nueva debe aparecer listada
    await waitFor(() => {
      expect(screen.getByText(/1 pendientes/i)).toBeTruthy();
    });

    // Re-render del padre
    rerender(
      <ToastProvider>
        <AutoForm
          currentAuto={null}
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
          saving={false}
        />
      </ToastProvider>
    );

    // Las fotos seleccionadas deben mantenerse y NO desaparecer
    expect(screen.getByText(/1 pendientes/i)).toBeTruthy();
  });

  it('keeps genuine File instances readable by FileReader without Proxy errors', async () => {
    const onSubmitMock = vi.fn().mockResolvedValue({});
    const { container } = renderAutoForm({ currentAuto: null, onSubmit: onSubmitMock });

    // Completar campos mínimos requeridos (0: marca, 1: modelo, 2: color, 3: ubicacion, 4: anio, 5: kilometros, 6: precio USD)
    const inputs = container.querySelectorAll('input.admin-input');
    fireEvent.change(inputs[0], { target: { value: 'Toyota' } });
    fireEvent.change(inputs[1], { target: { value: 'Corolla' } });
    fireEvent.change(inputs[4], { target: { value: '2023' } });
    fireEvent.change(inputs[5], { target: { value: '15000' } });
    fireEvent.change(inputs[6], { target: { value: '25000' } });

    const fileInput = container.querySelector('input#car-photos-upload-input');
    assertTestValue(fileInput, "fileInput");
    const photoFile = new File(['valid-binary-content'], 'corolla-front.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [photoFile] } });

    await waitFor(() => {
      expect(screen.getByText(/1 pendientes/i)).toBeTruthy();
    });

    // Enviar el formulario
    const form = container.querySelector('form#car-form');
    assertTestValue(form, "form");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(onSubmitMock).toHaveBeenCalledTimes(1);
    });

    const submissionArgs = onSubmitMock.mock.calls[0][0];
    expect(submissionArgs.newFiles).toHaveLength(1);

    const submittedFile = submissionArgs.newFiles[0];
    // Debe ser una instancia real de Blob / File
    expect(submittedFile instanceof Blob).toBe(true);
    expect(submittedFile instanceof File).toBe(true);

    // FileReader nativo debe ser capaz de procesarlo sin arrojar TypeError
    const reader = new FileReader();
    const readPromise = new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
    });
    reader.readAsDataURL(submittedFile);

    const result = await readPromise;
    expect(typeof result).toBe('string');
  });

  it('preserves existing photos and adds new photos when editing an existing vehicle', async () => {
    const existingAuto = {
      id: 88,
      marca: 'Ford',
      modelo: 'Focus',
      anio: 2020,
      kilometros: 45000,
      precio: 16000,
      fotos: ['https://r2.centronea.com/focus1.webp', 'https://r2.centronea.com/focus2.webp'],
    };

    const { container, rerender } = renderAutoForm({ currentAuto: normalizeAutoRow(existingAuto) });

    // Verificar que las fotos existentes están presentes
    expect(screen.getByText(/2 cargadas/i)).toBeTruthy();

    // Seleccionar una foto nueva
    const fileInput = container.querySelector('input#car-photos-upload-input');
    assertTestValue(fileInput, "fileInput");
    const newPhotoFile = new File(['new-photo-bytes'], 'focus-extra.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [newPhotoFile] } });

    await waitFor(() => {
      expect(screen.getByText(/1 pendientes/i)).toBeTruthy();
      expect(screen.getByText(/2 cargadas/i)).toBeTruthy();
    });

    // Modificar un campo
    const modeloInput = container.querySelectorAll<HTMLInputElement>('input.admin-input')[1];
    fireEvent.change(modeloInput, { target: { value: 'Focus Titanium' } });
    expect(modeloInput.value).toBe('Focus Titanium');

    // Simular re-render del padre con el mismo vehículo (mismo ID pero nueva referencia)
    rerender(
      <ToastProvider>
        <AutoForm
          currentAuto={normalizeAutoRow(existingAuto)}
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
          saving={false}
        />
      </ToastProvider>
    );

    // Los datos modificados y la foto nueva deben seguir presentes
    expect(modeloInput.value).toBe('Focus Titanium');
    expect(screen.getByText(/1 pendientes/i)).toBeTruthy();
    expect(screen.getByText(/2 cargadas/i)).toBeTruthy();
  });
});
