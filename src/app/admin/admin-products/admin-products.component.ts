import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ImageUploadService } from '../../services/image-upload.service';
import { AlertService } from '../../services/alert.service';
import { Item, Category, Subcategory } from '../../models/api.models';

@Component({
  selector: 'app-admin-items',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-products.component.html',
  styleUrls: ['./admin-products.component.css']
})
export class AdminProductsComponent implements OnInit {
  items: Item[] = [];
  categories: Category[] = [];
  loading: boolean = false;
  showAddModal: boolean = false;
  showEditModal: boolean = false;
  uploadingImage: boolean = false;
  showImagePreview: boolean = false;
  fullScreenImageUrl: string = '';
  // Cache for subcategories by category id
  subcategoriesMap: { [categoryId: number]: Subcategory[] } = {};
  loadingSubcategories: boolean = false;

  // Item photo gallery
  newItemImages: string[] = [];
  editItemImages: string[] = [];
  newImageUrl: string = '';
  editImageUrl: string = '';

  newItem: any = {
    name: '',
    description: '',
    salePrice: 0,
    rentPrice: 0,
    availability: 'SALE' as 'SALE' | 'RENT' | 'BOTH',
    stockQuantity: 0,
    categoryId: 0,
    subcategoryId: 0,
    imageCover: '',
    images: [],
    rating: 0
  };

  editItem: any = {};

  constructor(
    private apiService: ApiService,
    private imageUploadService: ImageUploadService,
    private alertService: AlertService
  ) {}

  ngOnInit(): void {
    this.loadItems();
    this.loadCategories();
  }

  loadItems(): void {
    this.loading = true;
    this.apiService.getAllItems().subscribe({
      next: (items) => {
        this.items = items;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading items:', err);
        this.loading = false;
      }
    });
  }

  loadCategories(): void {
    this.apiService.getAllCategories().subscribe({
      next: (categories) => {
        this.categories = categories;
      },
      error: (err) => {
        console.error('Error loading categories:', err);
      }
    });
  }

  openAddItemModal(): void {
    this.newItem = {
      name: '',
      description: '',
      salePrice: 0,
      rentPrice: 0,
      availability: 'SALE' as 'SALE' | 'RENT' | 'BOTH',
      stockQuantity: 0,
      categoryId: 0,
      subcategoryId: 0,
      imageCover: '',
      images: [],
      rating: 0
    };
    this.newItemImages = [];
    this.newImageUrl = '';
    this.showAddModal = true;
  }

  openEditItemModal(item: Item): void {
    this.editItem = {
      ...item,
      categoryId: Number(item.categoryId),
      subcategoryId: Number(item.subcategoryId)
    };

    this.editItemImages = this.toImageUrls(item);
    this.editImageUrl = '';

    // Load subcategories first, then show modal
    if (this.editItem.categoryId && this.editItem.categoryId > 0) {
      this.loadSubcategoriesForCategory(this.editItem.categoryId, () => {
        this.showEditModal = true;
      });
    } else {
      this.showEditModal = true;
    }
  }

  getItemCover(item: Item): string {
    const firstImage: any = item.images && item.images.length ? item.images[0] : null;
    const firstUrl = typeof firstImage === 'string' ? firstImage : firstImage?.imageUrl;
    return item.imageCover || firstUrl || '';
  }

  private toImageUrls(item: Item): string[] {
    const urls: string[] = [];
    const append = (value: any) => {
      const url = typeof value === 'string' ? value : value?.imageUrl;
      if (url && !urls.includes(url)) {
        urls.push(url);
      }
    };

    // The cover is treated as the first photo so saving the form preserves it.
    if (item.imageCover) {
      append(item.imageCover);
    }
    if (item.images && item.images.length) {
      item.images.forEach((image: any) => append(image));
    }

    return urls;
  }

  onCategoryChange(categoryId: number, isEdit: boolean = false): void {
    // Reset subcategory when category changes
    if (isEdit) {
      this.editItem.subcategoryId = 0;
      if (categoryId) this.loadSubcategoriesForCategory(categoryId);
    } else {
      this.newItem.subcategoryId = 0;
      if (categoryId) this.loadSubcategoriesForCategory(categoryId);
    }
  }

  loadSubcategoriesForCategory(categoryId: number, callback?: () => void): void {
    if (!categoryId) {
      if (callback) callback();
      return;
    }
    // If already cached, execute callback and return
    if (this.subcategoriesMap[categoryId]) {
      if (callback) callback();
      return;
    }

    this.loadingSubcategories = true;
    this.apiService.getSubcategoriesByCategory(categoryId).subscribe({
      next: (subs) => {
        this.subcategoriesMap[categoryId] = subs;
        this.loadingSubcategories = false;
        if (callback) callback();
      },
      error: (err) => {
        console.error('Error loading subcategories for category', categoryId, err);
        this.subcategoriesMap[categoryId] = [];
        this.loadingSubcategories = false;
        if (callback) callback();
      }
    });
  }

  private validateImage(file: File): boolean {
    if (!file.type.startsWith('image/')) {
      this.alertService.error('Invalid File', 'Please select an image file.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.alertService.error('Image Too Large', 'Each image must be less than 5MB.');
      return false;
    }
    return true;
  }

  async onNewImagesSelect(event: any): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files: File[] = Array.from(input.files || []);
    if (!files.length) return;

    this.uploadingImage = true;
    try {
      for (const file of files) {
        if (!this.validateImage(file)) continue;
        const response = await firstValueFrom(this.imageUploadService.uploadImage(file));
        if (response?.imageUrl && !this.newItemImages.includes(response.imageUrl)) {
          this.newItemImages.push(response.imageUrl);
        }
      }
    } catch (error) {
      this.alertService.error('Upload Failed', 'Failed to upload one or more images. Please try again.');
    } finally {
      this.uploadingImage = false;
      input.value = '';
    }
  }

  async onEditImagesSelect(event: any): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files: File[] = Array.from(input.files || []);
    if (!files.length) return;

    this.uploadingImage = true;
    try {
      for (const file of files) {
        if (!this.validateImage(file)) continue;
        const response = await firstValueFrom(this.imageUploadService.uploadImage(file));
        if (response?.imageUrl && !this.editItemImages.includes(response.imageUrl)) {
          this.editItemImages.push(response.imageUrl);
        }
      }
    } catch (error) {
      this.alertService.error('Upload Failed', 'Failed to upload one or more images. Please try again.');
    } finally {
      this.uploadingImage = false;
      input.value = '';
    }
  }

  addNewImageUrl(): void {
    const url = this.newImageUrl.trim();
    if (!url) return;
    if (this.newItemImages.includes(url)) {
      this.alertService.warning('Duplicate Image', 'This image has already been added.');
      return;
    }
    this.newItemImages.push(url);
    this.newImageUrl = '';
  }

  addEditImageUrl(): void {
    const url = this.editImageUrl.trim();
    if (!url) return;
    if (this.editItemImages.includes(url)) {
      this.alertService.warning('Duplicate Image', 'This image has already been added.');
      return;
    }
    this.editItemImages.push(url);
    this.editImageUrl = '';
  }

  removeNewImage(index: number): void {
    this.newItemImages.splice(index, 1);
  }

  removeEditImage(index: number): void {
    this.editItemImages.splice(index, 1);
  }

  moveNewImage(index: number, direction: number): void {
    this.swapImage(this.newItemImages, index, index + direction);
  }

  moveEditImage(index: number, direction: number): void {
    this.swapImage(this.editItemImages, index, index + direction);
  }

  setNewCover(index: number): void {
    this.moveToFront(this.newItemImages, index);
  }

  setEditCover(index: number): void {
    this.moveToFront(this.editItemImages, index);
  }

  private swapImage(list: string[], from: number, to: number): void {
    if (to < 0 || to >= list.length || from === to) return;
    [list[from], list[to]] = [list[to], list[from]];
  }

  private moveToFront(list: string[], index: number): void {
    if (index <= 0 || index >= list.length) return;
    const [url] = list.splice(index, 1);
    list.unshift(url);
  }

  openFullScreenImage(imageUrl: string): void {
    this.fullScreenImageUrl = imageUrl;
    this.showImagePreview = true;
  }

  closeFullScreenImage(): void {
    this.showImagePreview = false;
    this.fullScreenImageUrl = '';
  }

  async saveItem(): Promise<void> {
    const payload = {
      ...this.newItem,
      imageCover: this.newItemImages[0] || '',
      images: [...this.newItemImages]
    };

    this.apiService.createItem(payload as any).subscribe({
      next: (item) => {
        console.log('Item created successfully:', item);
        this.alertService.success('Item Created', 'Item has been created successfully!');
        this.showAddModal = false;
        this.loadItems();
        // Reset form
        this.newItem = {
          name: '',
          description: '',
          salePrice: 0,
          rentPrice: 0,
          availability: 'SALE' as 'SALE' | 'RENT' | 'BOTH',
          stockQuantity: 0,
          categoryId: 0,
          subcategoryId: 0,
          imageCover: '',
          images: [],
          rating: 0
        };
        this.newItemImages = [];
        this.newImageUrl = '';
      },
      error: (error) => {
        console.error('Error creating item:', error);
        this.alertService.error('Creation Failed', 'Failed to create item: ' + (error.error?.message || error.message || 'Unknown error'));
      }
    });
  }

  async updateItem(): Promise<void> {
    const payload = {
      ...this.editItem,
      imageCover: this.editItemImages[0] || '',
      images: [...this.editItemImages]
    };

    this.apiService.updateItem(this.editItem.id!, payload as any).subscribe({
      next: (item) => {
        console.log('Item updated successfully:', item);
        this.alertService.success('Item Updated', 'Item has been updated successfully!');
        this.showEditModal = false;
        this.loadItems();
        // Reset edit state
        this.editItemImages = [];
        this.editImageUrl = '';
      },
      error: (error) => {
        console.error('Error updating item:', error);
        this.alertService.error('Update Failed', 'Failed to update item: ' + (error.error?.message || error.message || 'Unknown error'));
      }
    });
  }

  deleteItem(id: number): void {
    // Removed confirm() - action will be confirmed by success alert
    this.apiService.deleteItem(id).subscribe({
      next: () => {
        console.log('Item deleted successfully');
        this.alertService.success('Item Deleted', 'Item has been deleted successfully!');
        this.loadItems();
      },
      error: (error) => {
        console.error('Error deleting item:', error);
        this.alertService.error('Deletion Failed', 'Failed to delete item: ' + (error.error?.message || error.message || 'Unknown error'));
      }
    });
  }

  getSubcategories(categoryId: number): Subcategory[] {
    if (!categoryId) return [];
    // Prefer cached map
    if (this.subcategoriesMap[categoryId]) return this.subcategoriesMap[categoryId];

    // Fallback to category.subcategories if present
    const category = this.categories.find(c => c.id === categoryId);
    if (category?.subcategories && category.subcategories.length) {
      // cache it for future
      this.subcategoriesMap[categoryId] = category.subcategories;
      return category.subcategories;
    }

    // Trigger a load and return empty for now (UI will update when loaded)
    this.loadSubcategoriesForCategory(categoryId);
    return [];
  }

  getAvailabilityBadgeClass(availability: string): string {
    switch (availability) {
      case 'SALE': return 'badge-sale';
      case 'RENT': return 'badge-rent';
      case 'BOTH': return 'badge-both';
      default: return '';
    }
  }

  getStockStatusClass(stock: number): string {
    if (stock === 0) return 'out-of-stock';
    if (stock < 10) return 'low-stock';
    return 'in-stock';
  }

  // Compare function for select dropdowns to match by id
  compareById(item1: any, item2: any): boolean {
    return item1 && item2 && Number(item1) === Number(item2);
  }
}
