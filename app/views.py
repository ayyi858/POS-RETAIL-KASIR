import csv
import uuid
from datetime import datetime, timedelta
from django.http import HttpResponse
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db.models import Sum, Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Kategori, Produk, ProfilKasir, Transaksi, ItemTransaksi, Pengaturan
from .serializers import (
    LoginSerializer, UserSerializer,
    KategoriSerializer,
    ProdukSerializer,
    ProfilKasirSerializer, KasirCreateSerializer, KasirUpdateSerializer,
    TransaksiSerializer, TransaksiCreateSerializer,
    PengaturanSerializer,
)


# ── Helpers ────────────────────────────────────────────────────────────────────

def is_owner(user):
    return user.is_authenticated and user.is_staff


def generate_nomor_transaksi():
    now = timezone.localtime()
    prefix = now.strftime('%Y%m%d')
    last = Transaksi.objects.filter(nomor__startswith=f'TRX-{prefix}').count()
    return f"TRX-{prefix}-{str(last + 1).zfill(4)}"


def ok(data=None, msg='Berhasil', status_code=200):
    resp = {'success': True, 'message': msg}
    if data is not None:
        resp['data'] = data
    return Response(resp, status=status_code)


def err(msg='Terjadi kesalahan', status_code=400, errors=None):
    resp = {'success': False, 'message': msg}
    if errors:
        resp['errors'] = errors
    return Response(resp, status=status_code)


# ── AUTH ───────────────────────────────────────────────────────────────────────

@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    ser = LoginSerializer(data=request.data)
    if not ser.is_valid():
        return err('Data tidak valid', errors=ser.errors)

    user = authenticate(
        username=ser.validated_data['username'],
        password=ser.validated_data['password'],
    )
    if not user:
        return err('Username atau password salah', 401)
    if not user.is_active:
        return err('Akun tidak aktif', 403)

    refresh = RefreshToken.for_user(user)
    return ok({
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': UserSerializer(user).data,
    }, 'Login berhasil')


@api_view(['POST'])
@permission_classes([AllowAny])
def token_refresh_view(request):
    try:
        refresh = RefreshToken(request.data.get('refresh'))
        return ok({'access': str(refresh.access_token)})
    except Exception:
        return err('Token tidak valid', 401)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me_view(request):
    return ok(UserSerializer(request.user).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout_view(request):
    try:
        token = RefreshToken(request.data.get('refresh'))
        token.blacklist()
    except Exception:
        pass
    return ok(msg='Logout berhasil')


# ── DASHBOARD ──────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_view(request):
    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    today = timezone.localdate()
    now = timezone.localtime()
    start_today = timezone.make_aware(datetime.combine(today, datetime.min.time()))
    end_today = timezone.make_aware(datetime.combine(today, datetime.max.time()))

    # Stats
    transaksi_hari_ini = Transaksi.objects.filter(created_at__range=(start_today, end_today))
    pendapatan_hari_ini = transaksi_hari_ini.aggregate(total=Sum('total'))['total'] or 0
    jumlah_transaksi_hari_ini = transaksi_hari_ini.count()

    # Month
    start_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    pendapatan_bulan = Transaksi.objects.filter(
        created_at__gte=start_month
    ).aggregate(total=Sum('total'))['total'] or 0

    total_produk_aktif = Produk.objects.filter(status='aktif').count()
    total_kasir = ProfilKasir.objects.filter(aktif=True).count()
    stok_rendah = Produk.objects.filter(stok__lte=models_stok_min_query(), status='aktif').count()

    # Chart - last 7 days
    period = request.query_params.get('period', 'harian')
    chart_data = build_chart_data(period)

    # Top 5 produk terlaris bulan ini
    top_produk = (
        ItemTransaksi.objects
        .filter(transaksi__created_at__gte=start_month)
        .values('nama_produk', 'barcode')
        .annotate(total_terjual=Sum('jumlah'), total_pendapatan=Sum('subtotal'))
        .order_by('-total_terjual')[:5]
    )

    return ok({
        'stats': {
            'pendapatan_hari_ini': int(pendapatan_hari_ini),
            'jumlah_transaksi_hari_ini': jumlah_transaksi_hari_ini,
            'pendapatan_bulan_ini': int(pendapatan_bulan),
            'total_produk_aktif': total_produk_aktif,
            'total_kasir': total_kasir,
            'stok_rendah': stok_rendah,
        },
        'chart': chart_data,
        'top_produk': list(top_produk),
    })


def models_stok_min_query():
    from django.db.models import F
    return F('stok_minimum')


def build_chart_data(period='harian'):
    now = timezone.localtime()
    labels, data = [], []

    if period == 'harian':
        for i in range(6, -1, -1):
            day = now - timedelta(days=i)
            date = day.date()
            start = timezone.make_aware(datetime.combine(date, datetime.min.time()))
            end = timezone.make_aware(datetime.combine(date, datetime.max.time()))
            total = Transaksi.objects.filter(created_at__range=(start, end)).aggregate(
                t=Sum('total'))['t'] or 0
            labels.append(day.strftime('%d/%m'))
            data.append(int(total))

    elif period == 'mingguan':
        for i in range(3, -1, -1):
            week_start = now - timedelta(weeks=i, days=now.weekday())
            week_end = week_start + timedelta(days=6)
            total = Transaksi.objects.filter(
                created_at__date__gte=week_start.date(),
                created_at__date__lte=week_end.date(),
            ).aggregate(t=Sum('total'))['t'] or 0
            labels.append(f"Minggu {4 - i}")
            data.append(int(total))

    elif period == 'bulanan':
        for i in range(5, -1, -1):
            # Go back i months from current month
            month_offset = now.month - i
            if month_offset <= 0:
                month = month_offset + 12
                year = now.year - 1
            else:
                month = month_offset
                year = now.year
            total = Transaksi.objects.filter(
                created_at__year=year,
                created_at__month=month,
            ).aggregate(t=Sum('total'))['t'] or 0
            MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
                      'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des']
            labels.append(MONTHS[month - 1])
            data.append(int(total))

    return {'labels': labels, 'data': data}


# ── KATEGORI ───────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def kategori_list(request):
    if request.method == 'GET':
        qs = Kategori.objects.all()
        q = request.query_params.get('q', '')
        if q:
            qs = qs.filter(nama__icontains=q)
        return ok(KategoriSerializer(qs, many=True).data)

    if not is_owner(request.user):
        return err('Akses ditolak', 403)
    ser = KategoriSerializer(data=request.data)
    if ser.is_valid():
        ser.save()
        return ok(ser.data, 'Kategori berhasil ditambahkan', 201)
    return err('Data tidak valid', errors=ser.errors)


@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def kategori_detail(request, pk):
    try:
        obj = Kategori.objects.get(pk=pk)
    except Kategori.DoesNotExist:
        return err('Kategori tidak ditemukan', 404)

    if request.method == 'GET':
        return ok(KategoriSerializer(obj).data)

    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    if request.method == 'PUT':
        ser = KategoriSerializer(obj, data=request.data, partial=True)
        if ser.is_valid():
            ser.save()
            return ok(ser.data, 'Kategori berhasil diperbarui')
        return err('Data tidak valid', errors=ser.errors)

    obj.delete()
    return ok(msg='Kategori berhasil dihapus')


# ── PRODUK ─────────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def produk_list(request):
    if request.method == 'GET':
        qs = Produk.objects.select_related('kategori').all()
        q = request.query_params.get('q', '')
        kategori_id = request.query_params.get('kategori', '')
        status_filter = request.query_params.get('status', '')
        stok_filter = request.query_params.get('stok', '')

        if q:
            qs = qs.filter(Q(nama__icontains=q) | Q(barcode__icontains=q))
        if kategori_id:
            qs = qs.filter(kategori_id=kategori_id)
        if status_filter:
            qs = qs.filter(status=status_filter)
        if stok_filter == 'rendah':
            from django.db.models import F
            qs = qs.filter(stok__lte=F('stok_minimum'))

        return ok(ProdukSerializer(qs, many=True).data)

    if not is_owner(request.user):
        return err('Akses ditolak', 403)
    ser = ProdukSerializer(data=request.data)
    if ser.is_valid():
        ser.save()
        return ok(ser.data, 'Produk berhasil ditambahkan', 201)
    return err('Data tidak valid', errors=ser.errors)


@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def produk_detail(request, pk):
    try:
        obj = Produk.objects.select_related('kategori').get(pk=pk)
    except Produk.DoesNotExist:
        return err('Produk tidak ditemukan', 404)

    if request.method == 'GET':
        return ok(ProdukSerializer(obj).data)

    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    if request.method == 'PUT':
        ser = ProdukSerializer(obj, data=request.data, partial=True)
        if ser.is_valid():
            ser.save()
            return ok(ser.data, 'Produk berhasil diperbarui')
        return err('Data tidak valid', errors=ser.errors)

    obj.delete()
    return ok(msg='Produk berhasil dihapus')


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def produk_cari(request):
    """Cari produk by barcode atau nama (untuk kasir POS)."""
    q = request.query_params.get('q', '').strip()
    if not q:
        return err('Parameter q diperlukan')
    try:
        produk = Produk.objects.get(barcode=q, status='aktif')
        return ok(ProdukSerializer(produk).data)
    except Produk.DoesNotExist:
        pass
    # fallback: search by name
    qs = Produk.objects.filter(nama__icontains=q, status='aktif')[:10]
    return ok(ProdukSerializer(qs, many=True).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def produk_adjust_stok(request, pk):
    """Adjust stok produk (tambah atau kurang)."""
    if not is_owner(request.user):
        return err('Akses ditolak', 403)
    try:
        obj = Produk.objects.get(pk=pk)
    except Produk.DoesNotExist:
        return err('Produk tidak ditemukan', 404)

    jumlah = request.data.get('jumlah')
    tipe = request.data.get('tipe', 'tambah')  # tambah | kurang | set

    try:
        jumlah = int(jumlah)
    except (TypeError, ValueError):
        return err('Jumlah tidak valid')

    if tipe == 'tambah':
        obj.stok += jumlah
    elif tipe == 'kurang':
        obj.stok = max(0, obj.stok - jumlah)
    elif tipe == 'set':
        obj.stok = max(0, jumlah)
    else:
        return err('Tipe tidak valid')

    obj.save(update_fields=['stok', 'updated_at'])
    return ok(ProdukSerializer(obj).data, 'Stok berhasil diperbarui')


# ── KASIR MANAGEMENT ──────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def kasir_list(request):
    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    if request.method == 'GET':
        qs = ProfilKasir.objects.select_related('user').all()
        q = request.query_params.get('q', '')
        if q:
            qs = qs.filter(
                Q(user__username__icontains=q) |
                Q(user__first_name__icontains=q) |
                Q(nomor_kasir__icontains=q)
            )
        return ok(ProfilKasirSerializer(qs, many=True).data)

    ser = KasirCreateSerializer(data=request.data)
    if ser.is_valid():
        user = ser.save()
        profil = ProfilKasir.objects.get(user=user)
        return ok(ProfilKasirSerializer(profil).data, 'Kasir berhasil ditambahkan', 201)
    return err('Data tidak valid', errors=ser.errors)


@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def kasir_detail(request, pk):
    if not is_owner(request.user):
        return err('Akses ditolak', 403)
    try:
        profil = ProfilKasir.objects.select_related('user').get(pk=pk)
    except ProfilKasir.DoesNotExist:
        return err('Kasir tidak ditemukan', 404)

    if request.method == 'GET':
        return ok(ProfilKasirSerializer(profil).data)

    if request.method == 'PUT':
        ser = KasirUpdateSerializer(data=request.data, context={'instance': profil})
        if ser.is_valid():
            d = ser.validated_data
            user = profil.user
            if 'first_name' in d:
                user.first_name = d['first_name']
            if 'last_name' in d:
                user.last_name = d['last_name']
            if 'email' in d:
                user.email = d['email']
            if d.get('password'):
                user.set_password(d['password'])
            user.save()
            if 'nomor_kasir' in d:
                profil.nomor_kasir = d['nomor_kasir']
            if 'aktif' in d:
                profil.aktif = d['aktif']
                user.is_active = d['aktif']
                user.save()
            profil.save()
            return ok(ProfilKasirSerializer(profil).data, 'Kasir berhasil diperbarui')
        return err('Data tidak valid', errors=ser.errors)

    profil.user.delete()  # cascade deletes profil too
    return ok(msg='Kasir berhasil dihapus')


# ── TRANSAKSI ──────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def transaksi_list(request):
    if request.method == 'GET':
        if not is_owner(request.user):
            return err('Akses ditolak', 403)
        qs = Transaksi.objects.select_related('kasir').prefetch_related('items').all()
        q = request.query_params.get('q', '')
        start = request.query_params.get('start', '')
        end = request.query_params.get('end', '')
        metode = request.query_params.get('metode', '')

        if q:
            qs = qs.filter(Q(nomor__icontains=q) | Q(kasir__username__icontains=q))
        if start:
            try:
                qs = qs.filter(created_at__date__gte=datetime.strptime(start, '%Y-%m-%d').date())
            except ValueError:
                pass
        if end:
            try:
                qs = qs.filter(created_at__date__lte=datetime.strptime(end, '%Y-%m-%d').date())
            except ValueError:
                pass
        if metode:
            qs = qs.filter(metode_bayar=metode)

        return ok(TransaksiSerializer(qs[:100], many=True).data)

    # POST - Create transaksi (kasir)
    ser = TransaksiCreateSerializer(data=request.data)
    if not ser.is_valid():
        return err('Data tidak valid', errors=ser.errors)

    d = ser.validated_data
    nomor = generate_nomor_transaksi()

    trx = Transaksi.objects.create(
        nomor=nomor,
        kasir=request.user,
        total=d['total'],
        bayar=d['bayar'],
        kembalian=d['kembalian'],
        metode_bayar=d['metode_bayar'],
        catatan=d.get('catatan', ''),
    )

    for item_data in d['items']:
        produk_id = item_data.get('produk_id')
        jumlah = int(item_data.get('jumlah', 1))
        harga = int(item_data.get('harga', 0))
        subtotal = int(item_data.get('subtotal', harga * jumlah))

        produk = None
        if produk_id:
            try:
                produk = Produk.objects.get(pk=produk_id)
                produk.stok = max(0, produk.stok - jumlah)
                produk.save(update_fields=['stok', 'updated_at'])
            except Produk.DoesNotExist:
                pass

        ItemTransaksi.objects.create(
            transaksi=trx,
            produk=produk,
            nama_produk=item_data.get('nama_produk', ''),
            barcode=item_data.get('barcode', ''),
            harga=harga,
            jumlah=jumlah,
            subtotal=subtotal,
        )

    return ok(TransaksiSerializer(trx).data, 'Transaksi berhasil disimpan', 201)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def transaksi_detail(request, pk):
    try:
        trx = Transaksi.objects.select_related('kasir').prefetch_related('items__produk').get(pk=pk)
    except Transaksi.DoesNotExist:
        return err('Transaksi tidak ditemukan', 404)
    if not is_owner(request.user) and trx.kasir != request.user:
        return err('Akses ditolak', 403)
    return ok(TransaksiSerializer(trx).data)


# ── LAPORAN ────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def laporan_view(request):
    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    start_str = request.query_params.get('start', '')
    end_str = request.query_params.get('end', '')

    today = timezone.localdate()
    try:
        start_date = datetime.strptime(start_str, '%Y-%m-%d').date() if start_str else today - timedelta(days=29)
        end_date = datetime.strptime(end_str, '%Y-%m-%d').date() if end_str else today
    except ValueError:
        start_date = today - timedelta(days=29)
        end_date = today

    qs = Transaksi.objects.filter(created_at__date__gte=start_date, created_at__date__lte=end_date)

    total_pendapatan = qs.aggregate(t=Sum('total'))['t'] or 0
    total_transaksi = qs.count()

    # Breakdown by day
    from django.db.models.functions import TruncDate
    daily = (
        qs.annotate(tanggal=TruncDate('created_at'))
        .values('tanggal')
        .annotate(pendapatan=Sum('total'), jumlah=Count('id'))
        .order_by('tanggal')
    )

    # By metode
    by_metode = qs.values('metode_bayar').annotate(
        total=Sum('total'), jumlah=Count('id')
    )

    # Top produk
    items_qs = ItemTransaksi.objects.filter(transaksi__in=qs)
    top_produk = (
        items_qs.values('nama_produk', 'barcode')
        .annotate(terjual=Sum('jumlah'), pendapatan=Sum('subtotal'))
        .order_by('-terjual')[:10]
    )

    return ok({
        'periode': {'start': str(start_date), 'end': str(end_date)},
        'ringkasan': {
            'total_pendapatan': int(total_pendapatan),
            'total_transaksi': total_transaksi,
            'rata_rata_transaksi': int(total_pendapatan / total_transaksi) if total_transaksi else 0,
        },
        'harian': [
            {'tanggal': str(d['tanggal']), 'pendapatan': int(d['pendapatan']), 'jumlah': d['jumlah']}
            for d in daily
        ],
        'by_metode': list(by_metode),
        'top_produk': list(top_produk),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def laporan_export(request):
    if not is_owner(request.user):
        return err('Akses ditolak', 403)

    start_str = request.query_params.get('start', '')
    end_str = request.query_params.get('end', '')
    today = timezone.localdate()
    try:
        start_date = datetime.strptime(start_str, '%Y-%m-%d').date() if start_str else today - timedelta(days=29)
        end_date = datetime.strptime(end_str, '%Y-%m-%d').date() if end_str else today
    except ValueError:
        start_date = today - timedelta(days=29)
        end_date = today

    qs = Transaksi.objects.filter(
        created_at__date__gte=start_date,
        created_at__date__lte=end_date,
    ).select_related('kasir').prefetch_related('items')

    response = HttpResponse(content_type='text/csv')
    response['Content-Disposition'] = f'attachment; filename="laporan_{start_date}_{end_date}.csv"'
    response.write('\ufeff')  # BOM for Excel

    writer = csv.writer(response)
    writer.writerow(['No Transaksi', 'Tanggal', 'Kasir', 'Metode Bayar', 'Total', 'Bayar', 'Kembalian'])
    for trx in qs:
        writer.writerow([
            trx.nomor,
            timezone.localtime(trx.created_at).strftime('%d/%m/%Y %H:%M'),
            trx.kasir.get_full_name() or trx.kasir.username if trx.kasir else '-',
            trx.get_metode_bayar_display(),
            int(trx.total),
            int(trx.bayar),
            int(trx.kembalian),
        ])
    return response


# ── PENGATURAN ─────────────────────────────────────────────────────────────────

@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def pengaturan_view(request):
    setting = Pengaturan.get_setting()
    if request.method == 'GET':
        # All authenticated users can read settings (kasir needs store name)
        return ok(PengaturanSerializer(setting).data)
    # Only owner can update
    if not is_owner(request.user):
        return err('Akses ditolak', 403)
    ser = PengaturanSerializer(setting, data=request.data, partial=True)
    if ser.is_valid():
        ser.save()
        return ok(ser.data, 'Pengaturan berhasil disimpan')
    return err('Data tidak valid', errors=ser.errors)
