/**
 * Pointer Events ile mouse + touch birleşik girdi.
 * Canvas piksel koordinatını dünya koordinatına çevirmek için dışarıdan bir fonksiyon alır.
 */
export interface InputHandlers {
  onMove(worldX: number): void;
  onRelease(worldX: number): void;
}

export class InputManager {
  private activePointer: number | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private toWorldX: (clientX: number) => number,
    private handlers: InputHandlers,
  ) {
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
    // iOS'ta uzun basma / bağlam menüsünü engelle
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down = (e: PointerEvent): void => {
    if (this.activePointer !== null) return;
    this.activePointer = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    this.handlers.onMove(this.toWorldX(e.clientX));
  };

  private move = (e: PointerEvent): void => {
    // Mouse: basılı olmasa da hover ile hedefle; touch: sadece aktif parmak.
    if (e.pointerType === 'mouse' || e.pointerId === this.activePointer) {
      this.handlers.onMove(this.toWorldX(e.clientX));
    }
  };

  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointer) return;
    this.activePointer = null;
    this.handlers.onRelease(this.toWorldX(e.clientX));
  };

  private cancel = (e: PointerEvent): void => {
    if (e.pointerId === this.activePointer) this.activePointer = null;
  };
}
