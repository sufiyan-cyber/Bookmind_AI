"""
Migration: add Collection and CollectionBook models.

Depends on 0002_add_reviews_count.
"""

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('books', '0002_add_reviews_count'),
    ]

    operations = [
        migrations.CreateModel(
            name='Collection',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=200, help_text='Display name of the collection')),
                ('description', models.TextField(blank=True, default='', help_text='Optional description')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'verbose_name_plural': 'Collections',
                'ordering': ['name'],
            },
        ),
        migrations.CreateModel(
            name='CollectionBook',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('added_at', models.DateTimeField(auto_now_add=True)),
                ('collection', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='collection_books',
                    to='books.collection',
                    help_text='The collection this entry belongs to',
                )),
                ('book', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='book_collections',
                    to='books.book',
                    help_text='The book being added to the collection',
                )),
            ],
            options={
                'verbose_name_plural': 'Collection Books',
                'ordering': ['-added_at'],
                'unique_together': {('collection', 'book')},
            },
        ),
    ]
