from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Kategori, Produk, ProfilKasir, Transaksi, ItemTransaksi, Pengaturan


# ── Auth ──────────────────────────────────────────────────────────────────────

class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)


class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    nomor_kasir = serializers.SerializerMethodField()
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'full_name',
                  'email', 'role', 'nomor_kasir', 'is_active']

    def get_role(self, obj):
        return 'owner' if obj.is_staff else 'kasir'

    def get_nomor_kasir(self, obj):
        try:
            return obj.profil_kasir.nomor_kasir
        except Exception:
            return None

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username


# ── Kategori ──────────────────────────────────────────────────────────────────

class KategoriSerializer(serializers.ModelSerializer):
    jumlah_produk = serializers.SerializerMethodField()

    class Meta:
        model = Kategori
        fields = ['id', 'nama', 'deskripsi', 'jumlah_produk', 'created_at']

    def get_jumlah_produk(self, obj):
        return obj.produk.count()


# ── Produk ────────────────────────────────────────────────────────────────────

class ProdukSerializer(serializers.ModelSerializer):
    kategori_nama = serializers.SerializerMethodField()
    stok_status = serializers.SerializerMethodField()

    class Meta:
        model = Produk
        fields = ['id', 'nama', 'barcode', 'kategori', 'kategori_nama',
                  'harga', 'stok', 'stok_minimum', 'status',
                  'stok_status', 'created_at', 'updated_at']

    def get_kategori_nama(self, obj):
        return obj.kategori.nama if obj.kategori else '-'

    def get_stok_status(self, obj):
        if obj.stok == 0:
            return 'habis'
        elif obj.stok <= obj.stok_minimum:
            return 'rendah'
        return 'normal'


# ── Kasir ─────────────────────────────────────────────────────────────────────

class ProfilKasirSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    full_name = serializers.SerializerMethodField()
    email = serializers.EmailField(source='user.email', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)

    class Meta:
        model = ProfilKasir
        fields = ['id', 'user', 'username', 'full_name', 'email',
                  'nomor_kasir', 'aktif', 'is_active', 'created_at']

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


class KasirCreateSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    nomor_kasir = serializers.CharField()

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError('Username sudah digunakan.')
        return value

    def validate_nomor_kasir(self, value):
        if ProfilKasir.objects.filter(nomor_kasir=value).exists():
            raise serializers.ValidationError('Nomor kasir sudah digunakan.')
        return value

    def create(self, validated_data):
        nomor_kasir = validated_data.pop('nomor_kasir')
        user = User.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            email=validated_data.get('email', ''),
            is_staff=False,
        )
        ProfilKasir.objects.create(user=user, nomor_kasir=nomor_kasir)
        return user


class KasirUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    nomor_kasir = serializers.CharField(required=False)
    aktif = serializers.BooleanField(required=False)

    def validate_nomor_kasir(self, value):
        instance = self.context.get('instance')
        qs = ProfilKasir.objects.filter(nomor_kasir=value)
        if instance:
            qs = qs.exclude(pk=instance.pk)
        if qs.exists():
            raise serializers.ValidationError('Nomor kasir sudah digunakan.')
        return value


# ── Transaksi ─────────────────────────────────────────────────────────────────

class ItemTransaksiSerializer(serializers.ModelSerializer):
    class Meta:
        model = ItemTransaksi
        fields = ['id', 'produk', 'nama_produk', 'barcode', 'harga', 'jumlah', 'subtotal']


class TransaksiSerializer(serializers.ModelSerializer):
    items = ItemTransaksiSerializer(many=True, read_only=True)
    kasir_nama = serializers.SerializerMethodField()
    metode_bayar_label = serializers.SerializerMethodField()

    class Meta:
        model = Transaksi
        fields = ['id', 'nomor', 'kasir', 'kasir_nama', 'total', 'bayar',
                  'kembalian', 'metode_bayar', 'metode_bayar_label',
                  'catatan', 'items', 'created_at']

    def get_kasir_nama(self, obj):
        if obj.kasir:
            return obj.kasir.get_full_name() or obj.kasir.username
        return '-'

    def get_metode_bayar_label(self, obj):
        return obj.get_metode_bayar_display()


class TransaksiCreateSerializer(serializers.Serializer):
    items = serializers.ListField(child=serializers.DictField(), min_length=1)
    total = serializers.DecimalField(max_digits=14, decimal_places=0)
    bayar = serializers.DecimalField(max_digits=14, decimal_places=0)
    kembalian = serializers.DecimalField(max_digits=14, decimal_places=0)
    metode_bayar = serializers.ChoiceField(choices=['tunai', 'debit', 'qris'])
    catatan = serializers.CharField(required=False, allow_blank=True, default='')


# ── Pengaturan ────────────────────────────────────────────────────────────────

class PengaturanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pengaturan
        fields = ['id', 'nama_toko', 'alamat', 'telepon', 'tagline']
