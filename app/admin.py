from django.contrib import admin
from .models import Kategori, Produk, ProfilKasir, Transaksi, ItemTransaksi, Pengaturan


class ItemTransaksiInline(admin.TabularInline):
    model = ItemTransaksi
    extra = 0
    readonly_fields = ['nama_produk', 'barcode', 'harga', 'jumlah', 'subtotal']


@admin.register(Transaksi)
class TransaksiAdmin(admin.ModelAdmin):
    list_display = ['nomor', 'kasir', 'total', 'metode_bayar', 'created_at']
    list_filter = ['metode_bayar', 'created_at']
    search_fields = ['nomor', 'kasir__username']
    inlines = [ItemTransaksiInline]
    readonly_fields = ['nomor', 'kasir', 'total', 'bayar', 'kembalian', 'created_at']


@admin.register(Produk)
class ProdukAdmin(admin.ModelAdmin):
    list_display = ['nama', 'barcode', 'kategori', 'harga', 'stok', 'status']
    list_filter = ['status', 'kategori']
    search_fields = ['nama', 'barcode']


@admin.register(Kategori)
class KategoriAdmin(admin.ModelAdmin):
    list_display = ['nama', 'deskripsi']
    search_fields = ['nama']


@admin.register(ProfilKasir)
class ProfilKasirAdmin(admin.ModelAdmin):
    list_display = ['nomor_kasir', 'user', 'aktif', 'created_at']
    search_fields = ['nomor_kasir', 'user__username']


@admin.register(Pengaturan)
class PengaturanAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not Pengaturan.objects.exists()


admin.site.site_header = 'POS Kasir Admin'
admin.site.site_title = 'POS Kasir'
admin.site.index_title = 'Panel Administrasi'
