from django.db import models

class Hairstyle(models.Model):
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    category = models.CharField(max_length=60,default='Featured')
    headline = models.CharField(max_length=160)
    top = models.CharField(max_length=140)
    barber_note = models.CharField(max_length=300,blank=True,default='')
    sides = models.CharField(max_length=140)
    finish = models.CharField(max_length=160)
    shapes = models.JSONField(default=list)
    textures = models.JSONField(default=list)
    lengths = models.JSONField(default=list)
    upkeep = models.CharField(max_length=12)
    position = models.PositiveSmallIntegerField(default=0)
    class Meta:
        ordering = ("position","name")
