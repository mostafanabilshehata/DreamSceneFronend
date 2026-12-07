import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ImageUploadService } from '../../services/image-upload.service';
import { AlertService } from '../../services/alert.service';
import { Video } from '../../models/api.models';

@Component({
  selector: 'app-admin-videos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-videos.component.html',
  styleUrls: ['./admin-videos.component.css']
})
export class AdminVideosComponent implements OnInit {
  videos: Video[] = [];
  loading: boolean = false;
  saving: boolean = false;
  uploadingVideo: boolean = false;
  uploadingThumbnail: boolean = false;

  showAddModal: boolean = false;
  showEditModal: boolean = false;

  newVideo: any = this.emptyVideo();
  editVideo: any = this.emptyVideo();

  newVideoFile: File | null = null;
  editVideoFile: File | null = null;
  newVideoPreview: string = '';
  editVideoPreview: string = '';

  newThumbnailFile: File | null = null;
  editThumbnailFile: File | null = null;
  newThumbnailPreview: string = '';
  editThumbnailPreview: string = '';

  constructor(
    private apiService: ApiService,
    private imageUploadService: ImageUploadService,
    private alertService: AlertService
  ) {}

  ngOnInit(): void {
    this.loadVideos();
  }

  private emptyVideo(): any {
    return {
      title: '',
      description: '',
      videoUrl: '',
      thumbnailUrl: '',
      displayOrder: 0,
      active: true
    };
  }

  loadVideos(): void {
    this.loading = true;
    this.apiService.getVideos(false).subscribe({
      next: (videos) => {
        this.videos = videos;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading videos:', err);
        this.alertService.error('Load Failed', 'Could not load videos.');
        this.loading = false;
      }
    });
  }

  openAddModal(): void {
    this.newVideo = this.emptyVideo();
    this.newVideo.displayOrder = this.videos.length;
    this.newVideoFile = null;
    this.newThumbnailFile = null;
    this.newVideoPreview = '';
    this.newThumbnailPreview = '';
    this.showAddModal = true;
  }

  closeAddModal(): void {
    this.showAddModal = false;
    this.cleanupPreview(this.newVideoPreview);
    this.newVideoFile = null;
    this.newThumbnailFile = null;
    this.newVideoPreview = '';
    this.newThumbnailPreview = '';
  }

  openEditModal(video: Video): void {
    this.editVideo = { ...this.emptyVideo(), ...video };
    this.editVideoFile = null;
    this.editThumbnailFile = null;
    this.editVideoPreview = '';
    this.editThumbnailPreview = video.thumbnailUrl || '';
    this.showEditModal = true;
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.cleanupPreview(this.editVideoPreview);
    this.editVideoFile = null;
    this.editThumbnailFile = null;
    this.editVideoPreview = '';
    this.editThumbnailPreview = '';
  }

  private cleanupPreview(url: string): void {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  onVideoSelect(event: any, isEdit: boolean): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const looksLikeVideo = file.type.startsWith('video/') ||
      /\.(mp4|webm|ogg|mov|m4v)$/i.test(file.name);
    if (!looksLikeVideo) {
      this.alertService.error('Invalid File', 'Please select a video file (MP4, WebM, OGG or MOV).');
      input.value = '';
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      this.alertService.error('Video Too Large', 'The video must be less than 100MB.');
      input.value = '';
      return;
    }

    const preview = URL.createObjectURL(file);
    if (isEdit) {
      this.cleanupPreview(this.editVideoPreview);
      this.editVideoFile = file;
      this.editVideoPreview = preview;
    } else {
      this.cleanupPreview(this.newVideoPreview);
      this.newVideoFile = file;
      this.newVideoPreview = preview;
    }
    input.value = '';
  }

  async onThumbnailSelect(event: any, isEdit: boolean): Promise<void> {
    try {
      const result = await this.imageUploadService.handleImageSelect(event);
      if (isEdit) {
        this.editThumbnailFile = result.file;
        this.editThumbnailPreview = result.preview;
      } else {
        this.newThumbnailFile = result.file;
        this.newThumbnailPreview = result.preview;
      }
    } catch (error) {
      this.alertService.error('Image Error', String(error));
    }
  }

  clearNewThumbnail(): void {
    this.cleanupPreview(this.newThumbnailPreview);
    this.newThumbnailFile = null;
    this.newThumbnailPreview = '';
    this.newVideo.thumbnailUrl = '';
  }

  clearEditThumbnail(): void {
    this.cleanupPreview(this.editThumbnailPreview);
    this.editThumbnailFile = null;
    this.editThumbnailPreview = '';
    this.editVideo.thumbnailUrl = '';
  }

  async saveVideo(): Promise<void> {
    if (!this.newVideo.title.trim()) {
      this.alertService.warning('Missing Title', 'Please enter a title for the video.');
      return;
    }

    this.saving = true;
    try {
      let videoUrl = (this.newVideo.videoUrl || '').trim();
      if (this.newVideoFile) {
        this.uploadingVideo = true;
        const uploaded = await this.imageUploadService.uploadVideo(this.newVideoFile).toPromise();
        videoUrl = uploaded?.videoUrl || '';
        this.uploadingVideo = false;
      }
      if (!videoUrl) {
        this.alertService.warning('Missing Video', 'Upload a video file or paste a video URL.');
        this.saving = false;
        return;
      }

      let thumbnailUrl = (this.newVideo.thumbnailUrl || '').trim();
      if (this.newThumbnailFile) {
        this.uploadingThumbnail = true;
        const response = await this.imageUploadService.uploadImage(this.newThumbnailFile).toPromise();
        thumbnailUrl = response?.imageUrl || '';
        this.uploadingThumbnail = false;
      }

      const payload = {
        title: this.newVideo.title.trim(),
        description: this.newVideo.description,
        videoUrl,
        thumbnailUrl,
        displayOrder: Number(this.newVideo.displayOrder) || 0,
        active: this.newVideo.active !== false
      };

      this.apiService.createVideo(payload).subscribe({
        next: () => {
          this.alertService.success('Video Added', 'The video has been added to the homepage slider.');
          this.saving = false;
          this.loadVideos();
          this.closeAddModal();
        },
        error: (err) => {
          console.error('Error creating video:', err);
          this.alertService.error('Creation Failed', 'Failed to add the video.');
          this.saving = false;
          this.uploadingVideo = false;
          this.uploadingThumbnail = false;
        }
      });
    } catch (error) {
      console.error('Error uploading video:', error);
      this.alertService.error(
        'Upload Failed',
        'Failed to upload the video file. You can also paste a YouTube or direct MP4 URL below and save again.'
      );
      this.saving = false;
      this.uploadingVideo = false;
      this.uploadingThumbnail = false;
    }
  }

  async updateVideo(): Promise<void> {
    if (!this.editVideo.title?.trim()) {
      this.alertService.warning('Missing Title', 'Please enter a title for the video.');
      return;
    }

    this.saving = true;
    try {
      let videoUrl = (this.editVideo.videoUrl || '').trim();
      if (this.editVideoFile) {
        this.uploadingVideo = true;
        const uploaded = await this.imageUploadService.uploadVideo(this.editVideoFile).toPromise();
        videoUrl = uploaded?.videoUrl || '';
        this.uploadingVideo = false;
      }
      if (!videoUrl) {
        this.alertService.warning('Missing Video', 'Upload a video file or paste a video URL.');
        this.saving = false;
        return;
      }

      let thumbnailUrl = (this.editThumbnailFile ? '' : (this.editVideo.thumbnailUrl || '')).trim();
      if (this.editThumbnailFile) {
        this.uploadingThumbnail = true;
        const response = await this.imageUploadService.uploadImage(this.editThumbnailFile).toPromise();
        thumbnailUrl = response?.imageUrl || '';
        this.uploadingThumbnail = false;
      }

      const payload = {
        title: this.editVideo.title.trim(),
        description: this.editVideo.description,
        videoUrl,
        thumbnailUrl,
        displayOrder: Number(this.editVideo.displayOrder) || 0,
        active: this.editVideo.active !== false
      };

      this.apiService.updateVideo(this.editVideo.id, payload).subscribe({
        next: () => {
          this.alertService.success('Video Updated', 'The video has been updated.');
          this.saving = false;
          this.loadVideos();
          this.closeEditModal();
        },
        error: (err) => {
          console.error('Error updating video:', err);
          this.alertService.error('Update Failed', 'Failed to update the video.');
          this.saving = false;
          this.uploadingVideo = false;
          this.uploadingThumbnail = false;
        }
      });
    } catch (error) {
      console.error('Error uploading video:', error);
      this.alertService.error(
        'Upload Failed',
        'Failed to upload the video file. You can also paste a YouTube or direct MP4 URL below and save again.'
      );
      this.saving = false;
      this.uploadingVideo = false;
      this.uploadingThumbnail = false;
    }
  }

  deleteVideo(video: Video): void {
    if (!confirm(`Delete "${video.title}" from the homepage slider?`)) return;

    this.apiService.deleteVideo(video.id).subscribe({
      next: () => {
        this.alertService.success('Video Deleted', 'The video has been removed.');
        this.loadVideos();
      },
      error: (err) => {
        console.error('Error deleting video:', err);
        this.alertService.error('Deletion Failed', 'Failed to delete the video.');
      }
    });
  }

  toggleActive(video: Video): void {
    const payload = { ...video, active: !video.active };
    this.apiService.updateVideo(video.id, payload).subscribe({
      next: () => this.loadVideos(),
      error: (err) => {
        console.error('Error toggling video:', err);
        this.alertService.error('Update Failed', 'Could not change the video visibility.');
      }
    });
  }

  moveVideo(index: number, direction: number): void {
    const target = index + direction;
    if (target < 0 || target >= this.videos.length) return;

    const reordered = [...this.videos];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    this.videos = reordered;

    const updates = reordered.map((video, order) =>
      this.apiService.updateVideo(video.id, { ...video, displayOrder: order })
    );

    forkJoin(updates).subscribe({
      next: () => this.loadVideos(),
      error: (err) => {
        console.error('Error reordering videos:', err);
        this.alertService.error('Reorder Failed', 'Could not save the new video order.');
        this.loadVideos();
      }
    });
  }

  getThumbnail(video: Video): string {
    if (video.thumbnailUrl) return video.thumbnailUrl;
    const id = this.getYouTubeId(video.videoUrl);
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
  }

  isYouTube(url: string): boolean {
    return /youtu\.?be/i.test(url || '');
  }

  private getYouTubeId(url: string): string | null {
    if (!url) return null;
    const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    return match ? match[1] : null;
  }
}
