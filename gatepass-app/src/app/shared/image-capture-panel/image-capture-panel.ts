import {
  Component,
  ElementRef,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

/**
 * Plate-recognition style image capture: preview box, upload & scan, camera, download.
 */
@Component({
  selector: 'app-image-capture-panel',
  templateUrl: './image-capture-panel.html',
  styleUrl: './image-capture-panel.scss',
})
export class ImageCapturePanel {
  readonly imageUrl = model<string | null>(null);
  readonly scanning = input(false);
  readonly progress = input(0);
  readonly placeholder = input('Upload a photo');
  readonly scanLabel = input('Reading…');
  readonly downloadFileName = input('capture.png');
  readonly hint = input<string | null>(null);

  /** Fired when a new image is ready (upload or camera capture). */
  readonly imageCaptured = output<string>();

  readonly cameraActive = signal(false);

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private stream: MediaStream | null = null;

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      this.setImage(dataUrl);
    };
    reader.readAsDataURL(file);
    (event.target as HTMLInputElement).value = '';
  }

  async startCamera(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      this.cameraActive.set(true);
      const el = this.video()?.nativeElement;
      if (el) {
        el.srcObject = this.stream;
        await el.play();
      }
    } catch {
      this.cameraActive.set(false);
      alert('Unable to access camera. You can upload a photo instead.');
    }
  }

  capturePhoto(): void {
    const video = this.video()?.nativeElement;
    const canvas = this.canvas()?.nativeElement;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    this.setImage(canvas.toDataURL('image/png'));
    this.stopCamera();
  }

  stopCamera(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.cameraActive.set(false);
  }

  clearPhoto(): void {
    this.imageUrl.set(null);
  }

  private setImage(dataUrl: string): void {
    this.imageUrl.set(dataUrl);
    this.imageCaptured.emit(dataUrl);
  }
}
