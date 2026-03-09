from django.contrib import admin
from django.urls import path, include
from django.views.generic import TemplateView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('app.urls')),
    # Frontend pages
    path('', TemplateView.as_view(template_name='index.html'), name='login'),
    path('owner/', TemplateView.as_view(template_name='owner.html'), name='owner'),
    path('kasir/', TemplateView.as_view(template_name='kasir.html'), name='kasir'),
]
