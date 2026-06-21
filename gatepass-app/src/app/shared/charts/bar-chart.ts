import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  ViewChild,
} from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-bar-chart',
  template: `<div class="chart-wrap"><canvas #canvas></canvas></div>`,
  styles: `
    .chart-wrap { position: relative; height: 280px; width: 100%; }
    canvas { max-height: 280px; }
  `,
})
export class BarChart implements AfterViewInit, OnChanges {
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;
  @Input() labels: string[] = [];
  @Input() values: number[] = [];
  @Input() title = '';
  @Input() color = '#7c3aed';

  private chart: Chart | null = null;

  ngAfterViewInit(): void {
    this.render();
  }

  ngOnChanges(): void {
    this.render();
  }

  private render(): void {
    if (!this.canvasRef?.nativeElement) return;
    this.chart?.destroy();
    const config: ChartConfiguration = {
      type: 'bar',
      data: {
        labels: this.labels,
        datasets: [
          {
            label: this.title,
            data: this.values,
            backgroundColor: this.color,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: !!this.title } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
    this.chart = new Chart(this.canvasRef.nativeElement, config);
  }
}
