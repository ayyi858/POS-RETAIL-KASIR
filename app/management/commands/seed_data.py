import random
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.utils import timezone
from datetime import timedelta
from app.models import Kategori, Produk, ProfilKasir, Transaksi, ItemTransaksi, Pengaturan


KATEGORI_DATA = [
    ('Minuman', 'Minuman kemasan dan segar'),
    ('Makanan', 'Makanan ringan dan siap santap'),
    ('Kebersihan', 'Produk kebersihan diri dan rumah'),
    ('Rokok', 'Rokok dan tembakau'),
    ('Sembako', 'Kebutuhan pokok sehari-hari'),
]

PRODUK_DATA = [
    ('Aqua 600ml', '8996001234001', 'Minuman', 4000, 80),
    ('Teh Botol Sosro 350ml', '8996001234002', 'Minuman', 5000, 60),
    ('Pocari Sweat 500ml', '8996001234003', 'Minuman', 8500, 45),
    ('Coca-Cola 390ml', '8996001234004', 'Minuman', 7000, 50),
    ('Kopi ABC Susu 200ml', '8996001234005', 'Minuman', 5500, 70),
    ('Indomie Goreng', '8996001234006', 'Makanan', 3500, 120),
    ('Indomie Soto', '8996001234007', 'Makanan', 3500, 100),
    ('Chitato Sapi Panggang 68g', '8996001234008', 'Makanan', 12000, 40),
    ('Qtela Cassava 120g', '8996001234009', 'Makanan', 15000, 30),
    ('Biscuit Roma Kelapa', '8996001234010', 'Makanan', 5000, 55),
    ('Sabun Lifebuoy 85g', '8996001234011', 'Kebersihan', 5000, 35),
    ('Shampoo Pantene 170ml', '8996001234012', 'Kebersihan', 18000, 25),
    ('Odol Pepsodent 75g', '8996001234013', 'Kebersihan', 9500, 40),
    ('Sabun Mandi Dettol 100g', '8996001234014', 'Kebersihan', 8000, 30),
    ('Sampo Rejoice 170ml', '8996001234015', 'Kebersihan', 15000, 20),
    ('Surya Pro Mild', '8996001234016', 'Rokok', 25000, 50),
    ('Djarum Super 12', '8996001234017', 'Rokok', 28000, 45),
    ('Beras Pandan Wangi 5kg', '8996001234018', 'Sembako', 75000, 20),
    ('Minyak Goreng Bimoli 2L', '8996001234019', 'Sembako', 42000, 25),
    ('Gula Pasir 1kg', '8996001234020', 'Sembako', 17000, 30),
]


class Command(BaseCommand):
    help = 'Seed data demo untuk POS Kasir'

    def handle(self, *args, **kwargs):
        self.stdout.write('⚙️  Menyiapkan data demo...')

        # Pengaturan
        setting = Pengaturan.get_setting()
        setting.nama_toko = 'Toko Maju Jaya'
        setting.alamat = 'Jl. Pahlawan No. 10, Kota'
        setting.telepon = '021-1234567'
        setting.tagline = 'Belanja Hemat, Hidup Nyaman'
        setting.save()

        # Owner
        if not User.objects.filter(username='admin').exists():
            User.objects.create_superuser('admin', 'admin@pos.com', 'admin123',
                                          first_name='Administrator')
            self.stdout.write(self.style.SUCCESS('✅ Owner: admin / admin123'))
        else:
            self.stdout.write('⏭  Owner sudah ada, skip.')

        # Kasir
        kasir_accounts = [
            ('kasir1', 'kasir123', 'Budi', 'Santoso', 'K01'),
            ('kasir2', 'kasir123', 'Siti', 'Rahayu', 'K02'),
        ]
        for username, pw, first, last, nomor in kasir_accounts:
            if not User.objects.filter(username=username).exists():
                user = User.objects.create_user(username, f'{username}@pos.com', pw,
                                                first_name=first, last_name=last)
                ProfilKasir.objects.create(user=user, nomor_kasir=nomor)
                self.stdout.write(self.style.SUCCESS(f'✅ Kasir: {username} / {pw}'))
            else:
                self.stdout.write(f'⏭  {username} sudah ada, skip.')

        # Kategori
        for nama, deskripsi in KATEGORI_DATA:
            Kategori.objects.get_or_create(nama=nama, defaults={'deskripsi': deskripsi})
        self.stdout.write(self.style.SUCCESS('✅ Kategori selesai'))

        # Produk
        for nama, barcode, kat_nama, harga, stok in PRODUK_DATA:
            kat = Kategori.objects.filter(nama=kat_nama).first()
            Produk.objects.get_or_create(
                barcode=barcode,
                defaults=dict(nama=nama, kategori=kat, harga=harga, stok=stok, stok_minimum=5)
            )
        self.stdout.write(self.style.SUCCESS('✅ Produk selesai'))

        # Transaksi sample (last 30 days)
        if Transaksi.objects.count() == 0:
            self._seed_transaksi()
            self.stdout.write(self.style.SUCCESS('✅ Transaksi sample selesai'))

        self.stdout.write(self.style.SUCCESS('\n🎉 Seed data selesai! Jalankan server lalu buka http://127.0.0.1:8000/'))

    def _seed_transaksi(self):
        kasir_users = User.objects.filter(is_staff=False)
        produk_list = list(Produk.objects.all())
        if not kasir_users.exists() or not produk_list:
            return

        metode_list = ['tunai', 'debit', 'qris']
        now = timezone.now()
        counter = 0

        for days_ago in range(30, -1, -1):
            count = random.randint(5, 20)
            for _ in range(count):
                counter += 1
                kasir = random.choice(kasir_users)
                metode = random.choice(metode_list)
                trx_time = now - timedelta(days=days_ago,
                                           hours=random.randint(8, 21),
                                           minutes=random.randint(0, 59))
                date_str = trx_time.strftime('%Y%m%d')
                nomor = f'TRX-{date_str}-{str(counter).zfill(4)}'

                items_count = random.randint(1, 5)
                picked = random.sample(produk_list, min(items_count, len(produk_list)))
                total = 0
                trx = Transaksi(nomor=nomor, kasir=kasir, total=0,
                                bayar=0, kembalian=0, metode_bayar=metode)
                trx.save()
                # Manually set created_at
                Transaksi.objects.filter(pk=trx.pk).update(created_at=trx_time)

                for p in picked:
                    qty = random.randint(1, 3)
                    subtotal = int(p.harga) * qty
                    total += subtotal
                    ItemTransaksi.objects.create(
                        transaksi=trx, produk=p,
                        nama_produk=p.nama, barcode=p.barcode,
                        harga=p.harga, jumlah=qty, subtotal=subtotal
                    )

                bayar = total + random.choice([0, 0, 500, 1000, 5000, 10000])
                kembalian = bayar - total
                Transaksi.objects.filter(pk=trx.pk).update(
                    total=total, bayar=bayar, kembalian=kembalian
                )
