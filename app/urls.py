from django.urls import path
from . import views

urlpatterns = [
    # Auth
    path('auth/login/', views.login_view),
    path('auth/refresh/', views.token_refresh_view),
    path('auth/me/', views.me_view),
    path('auth/logout/', views.logout_view),

    # Dashboard
    path('dashboard/', views.dashboard_view),

    # Kategori
    path('kategori/', views.kategori_list),
    path('kategori/<int:pk>/', views.kategori_detail),

    # Produk
    path('produk/', views.produk_list),
    path('produk/cari/', views.produk_cari),
    path('produk/<int:pk>/', views.produk_detail),
    path('produk/<int:pk>/stok/', views.produk_adjust_stok),

    # Kasir
    path('kasir/', views.kasir_list),
    path('kasir/<int:pk>/', views.kasir_detail),

    # Transaksi
    path('transaksi/', views.transaksi_list),
    path('transaksi/<int:pk>/', views.transaksi_detail),

    # Laporan
    path('laporan/', views.laporan_view),
    path('laporan/export/', views.laporan_export),

    # Pengaturan
    path('pengaturan/', views.pengaturan_view),
]
