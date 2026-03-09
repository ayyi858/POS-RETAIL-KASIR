from django.db import models
from django.contrib.auth.models import User


class Pengaturan(models.Model):
    nama_toko = models.CharField(max_length=200, default='POS System')
    alamat = models.TextField(blank=True)
    telepon = models.CharField(max_length=20, blank=True)
    tagline = models.CharField(max_length=200, blank=True, default='Toko Retail Terpercaya')

    class Meta:
        verbose_name_plural = 'Pengaturan'

    def __str__(self):
        return self.nama_toko

    @classmethod
    def get_setting(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class Kategori(models.Model):
    nama = models.CharField(max_length=100)
    deskripsi = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['nama']
        verbose_name_plural = 'Kategori'

    def __str__(self):
        return self.nama


class Produk(models.Model):
    STATUS_CHOICES = [('aktif', 'Aktif'), ('nonaktif', 'Nonaktif')]

    nama = models.CharField(max_length=200)
    barcode = models.CharField(max_length=100, unique=True)
    kategori = models.ForeignKey(
        Kategori, on_delete=models.SET_NULL, null=True, blank=True, related_name='produk'
    )
    harga = models.DecimalField(max_digits=12, decimal_places=0)
    stok = models.IntegerField(default=0)
    stok_minimum = models.IntegerField(default=5)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='aktif')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['nama']
        verbose_name_plural = 'Produk'

    def __str__(self):
        return self.nama


class ProfilKasir(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profil_kasir')
    nomor_kasir = models.CharField(max_length=10, unique=True)
    aktif = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = 'Profil Kasir'

    def __str__(self):
        return f"Kasir {self.nomor_kasir} - {self.user.get_full_name() or self.user.username}"


class Transaksi(models.Model):
    METODE_CHOICES = [
        ('tunai', 'Tunai'),
        ('debit', 'Debit'),
        ('qris', 'QRIS'),
    ]

    nomor = models.CharField(max_length=30, unique=True)
    kasir = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='transaksi')
    total = models.DecimalField(max_digits=14, decimal_places=0)
    bayar = models.DecimalField(max_digits=14, decimal_places=0)
    kembalian = models.DecimalField(max_digits=14, decimal_places=0)
    metode_bayar = models.CharField(max_length=10, choices=METODE_CHOICES)
    catatan = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name_plural = 'Transaksi'

    def __str__(self):
        return self.nomor


class ItemTransaksi(models.Model):
    transaksi = models.ForeignKey(Transaksi, on_delete=models.CASCADE, related_name='items')
    produk = models.ForeignKey(Produk, on_delete=models.SET_NULL, null=True, blank=True)
    nama_produk = models.CharField(max_length=200)
    barcode = models.CharField(max_length=100)
    harga = models.DecimalField(max_digits=12, decimal_places=0)
    jumlah = models.IntegerField()
    subtotal = models.DecimalField(max_digits=14, decimal_places=0)

    class Meta:
        verbose_name_plural = 'Item Transaksi'

    def __str__(self):
        return f"{self.transaksi.nomor} - {self.nama_produk}"
